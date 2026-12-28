#import <AVFoundation/AVFoundation.h>

static AVAudioRecorder *recorder;
static NSTask *transcriber;
static NSURL *recordingFolder;
static BOOL requestingMic;
static unsigned micGeneration;

static void voice_message(NSString *kind, NSString *data) {
    [shell callAsyncJavaScript:@"window.receive?.({kind,data})" arguments:@{@"kind":kind,@"data":data}
        inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:nil];
}

static void stop_dictation(void) {
    ++micGeneration;
    requestingMic = NO;
    [recorder stop];
    recorder = nil;
    if (transcriber.running) [transcriber terminate];
    transcriber = nil;
    if (recordingFolder) [NSFileManager.defaultManager removeItemAtURL:recordingFolder error:nil];
    recordingFolder = nil;
    if (!closed) voice_message(@"voiceState",@"idle");
}

static void transcribe(NSURL *wav) {
    voice_message(@"voiceState",@"transcribing");
    NSTask *task = [NSTask new];
    task.executableURL = [NSURL fileURLWithPath:@"/opt/homebrew/bin/whisper-cli"];
    NSString *model = [NSHomeDirectory() stringByAppendingPathComponent:@".local/share/whisper/ggml-base.bin"];
    task.arguments = @[@"-m",model,@"-l",@"auto",@"-nt",@"-otxt",@"-f",wav.path];
    task.standardOutput = task.standardError = NSFileHandle.fileHandleWithNullDevice;
    transcriber = task;
    task.terminationHandler = ^(NSTask *done) {
        dispatch_async(dispatch_get_main_queue(), ^{
            if (done != transcriber) return;
            NSString *text = done.terminationStatus ? nil : [NSString stringWithContentsOfURL:
                [wav URLByAppendingPathExtension:@"txt"] encoding:NSUTF8StringEncoding error:nil];
            stop_dictation();
            if (text.length) voice_message(@"voiceText",text);
            else voice_message(@"notice",done.terminationStatus ? @"Local transcription failed. Check Whisper and the base model." : @"No speech detected.");
        });
    };
    if (![task launchAndReturnError:nil]) {
        stop_dictation();
        voice_message(@"notice",@"Could not start whisper-cli.");
    }
}

static void dictation(NSString *op) {
    if ([op isEqual:@"voiceCancel"]) { stop_dictation(); return; }
    if ([op isEqual:@"voiceStop"]) {
        if (recorder) {
            NSURL *wav = recorder.url;
            [recorder stop];
            recorder = nil;
            transcribe(wav);
        } else if (requestingMic) stop_dictation();
        return;
    }
    if (requestingMic || recorder || transcriber) return;
    requestingMic = YES;
    unsigned token = ++micGeneration;
    [AVCaptureDevice requestAccessForMediaType:AVMediaTypeAudio completionHandler:^(BOOL granted) {
        dispatch_async(dispatch_get_main_queue(), ^{
            if (token != micGeneration || closed) return;
            requestingMic = NO;
            if (!granted) {
                voice_message(@"notice",@"Allow Bloodline View2 in System Settings → Privacy & Security → Microphone.");
                return;
            }
            g_autofree char *folder = g_dir_make_tmp("bloodline-voice-XXXXXX",NULL);
            if (folder) {
                recordingFolder = [NSURL fileURLWithPath:@(folder) isDirectory:YES];
                NSDictionary *format = @{AVFormatIDKey:@(kAudioFormatLinearPCM), AVSampleRateKey:@16000,
                    AVNumberOfChannelsKey:@1, AVLinearPCMBitDepthKey:@16, AVLinearPCMIsFloatKey:@NO};
                recorder = [[AVAudioRecorder alloc] initWithURL:[recordingFolder URLByAppendingPathComponent:@"speech.wav"]
                    settings:format error:nil];
            }
            if ([recorder record]) voice_message(@"voiceState",@"recording");
            else { stop_dictation(); voice_message(@"notice",@"Could not start the microphone."); }
        });
    }];
}
