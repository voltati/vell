// Exercise the same native transcription and cleanup path without opening a microphone.
// Pass a 16 kHz mono WAV containing "local microphone transcription" as argv[1].
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#include <glib.h>
static BOOL closed;
static NSString *text;
@interface VoiceProbe : NSObject
@end
@implementation VoiceProbe
- (void)callAsyncJavaScript:(NSString *)script arguments:(NSDictionary *)args inFrame:(id)frame
             inContentWorld:(id)world completionHandler:(id)completion {
    if ([args[@"kind"] isEqual:@"voiceText"]) text = args[@"data"];
}
@end
static VoiceProbe *shell;
#include "voice.inc"
int main(int argc, char **argv) {
    @autoreleasepool {
        if (argc != 2) return 2;
        shell = [VoiceProbe new];
        g_autofree char *dir = g_dir_make_tmp("view2-test-XXXXXX",NULL);
        if (!dir) return 2;
        recordingFolder = [NSURL fileURLWithPath:@(dir) isDirectory:YES];
        NSURL *wav = [recordingFolder URLByAppendingPathComponent:@"speech.wav"];
        if (![NSFileManager.defaultManager copyItemAtPath:@(argv[1]) toPath:wav.path error:nil]) return 2;
        transcribe(wav);
        NSDate *end = [NSDate dateWithTimeIntervalSinceNow:60];
        while (transcriber && end.timeIntervalSinceNow > 0)
            [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.1]];
        if (![text localizedCaseInsensitiveContainsString:@"local microphone transcription"] ||
            [NSFileManager.defaultManager fileExistsAtPath:@(dir)]) return 1;
        puts("Voice transcription, result delivery and cleanup OK");
    }
}
