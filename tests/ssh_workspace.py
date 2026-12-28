#!/usr/bin/env python3
"""Real loopback SSH transport, disposable host keys and offline provider protocols."""
import base64, json, os, pwd, select, shlex, shutil, socket, subprocess as sp, tempfile, time
from pathlib import Path

repo = Path(__file__).resolve().parents[1]
binary = repo / 'build/blood-workspace'
command = 'exec "$HOME/.local/bin/vell-ssh-v1" --ssh-backend-v1'


def run(*args, **kw):
    sp.run(args, check=True, **kw)

def port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]

def setup(tmp):
    project = tmp / "remote project ' ; touch NO"
    project.mkdir()
    (project / "main.txt").write_text("before\n")
    (project / "outside").symlink_to(tmp / "private")
    (tmp / "private").write_text("never expose")
    for args in (['init','-q'], ['config','user.email','fixture@example.invalid'], ['config','user.name','Test'], ['add','.'], ['commit','-qm','base']):
        run('git', *args, cwd=project)
    for name in ['host', 'client']:
        run('ssh-keygen','-q','-N','','-t','ed25519','-f',tmp/name)
    listen = port()
    (tmp/'known').write_text(f"[127.0.0.1]:{listen} "+(tmp/'host.pub').read_text())
    user = pwd.getpwuid(os.getuid()).pw_name
    (tmp/'config').write_text(f"""Host fixture
    Hostname 127.0.0.1
    Port {listen}
    User {user}
    UserKnownHostsFile {tmp}/known
    IdentityFile {tmp}/client
    IdentitiesOnly yes
    StrictHostKeyChecking yes
""")
    tools = tmp/'.local/bin'
    tools.mkdir(parents=True)
    (tools/'vell-ssh-v1').symlink_to(binary)
    for name in ('codex','agy','claude','opencode'):
        (tools/name).symlink_to(repo/'tests/provider.py')
    (tmp/'sshd').write_text(f"""ListenAddress 127.0.0.1
Port {listen}
HostKey {tmp}/host
AuthorizedKeysFile {tmp}/client.pub
PidFile {tmp}/pid
PasswordAuthentication no
KbdInteractiveAuthentication no
UsePAM no
AllowUsers {user}
AllowTcpForwarding local
ForceCommand test "$SSH_ORIGINAL_COMMAND" = '{command}' || exit 64; export HOME={tmp} SHELL=/bin/sh CODEX_HOME={tmp}/.codex; exec "$HOME/.local/bin/vell-ssh-v1" --ssh-backend-v1
""")
    return project

def exercise(tmp, project):
    ssh = ['ssh','-F',tmp/'config','-T','-o','BatchMode=yes','--','fixture',command]
    with sp.Popen(ssh, stdin=sp.PIPE, stdout=sp.PIPE, bufsize=0) as p:
        def send(op, **payload):
            p.stdin.write((json.dumps(dict(op=op, **payload))+'\n').encode())
        def wait(kind, test=lambda m: True):
            end = time.monotonic()+12
            while time.monotonic()<end and select.select([p.stdout],[],[],max(0,end-time.monotonic()))[0]:
                line = p.stdout.readline()
                assert line, ('SSH closed',kind)
                msg = json.loads(line)
                if msg['kind']==kind and test(msg): return msg['data']
            raise AssertionError('timeout: '+kind)
        try:
            send('hello',version=1,root=str(project))
            assert wait('sshHello')=='1'
            send('ready')
            assert json.loads(wait('state'))['selected']==str(project)
            send('chosen',key='project',data=str(tmp))
            wait('notice', lambda m:'unavailable over SSH' in m['data'])
            send('files')
            assert 'main.txt' in json.loads(wait('files'))
            send('workspaceRead',path='main.txt')
            assert wait('fileLoaded')=='before\n'
            send('workspaceSave',chat=str(project),expected='before\n',path='main.txt',content='via SSH\n')
            assert wait('fileSaved')=='via SSH\n'
            assert (project/'main.txt').read_text()=='via SSH\n'
            send('workspaceSave',chat=str(project),path='main.txt',expected='before\n',content='stale')
            wait('fileError')
            assert (project/'main.txt').read_text()=='via SSH\n'
            for path in ['../private' ,'outside',str(tmp/'private')]:
                send('workspaceSave',chat=str(project),expected='before\n',path=path,content='bad')
                wait('fileError')
            assert (tmp/'private').read_text()=='never expose'
            send('gitBranches')
            assert json.loads(wait('branches'))['current']
            send('terminalOpen',tab='1')
            wait('terminalReady')
            send('terminalInput',key=str(project),tab='1',data='pwd > cwd.txt; echo VELL_$((6*7))\r')
            wait('terminal',lambda m:b'VELL_42' in base64.b64decode(m['data']))
            assert (project/'cwd.txt').read_text().strip()==str(project)
            send('terminalInput',key=str(project),tab='1',data='export VELL_SESSION=9591\r')
            send('prompt',data='Check remote permissions')
            wait('approval', lambda m:'Fixture command 101' in m['data'])
            with sp.Popen(ssh, stdin=sp.PIPE, stdout=sp.PIPE) as second:
                second.stdin.write((json.dumps(dict(root=str(project),version=1))+'\n').encode())
                second.stdin.flush()
                assert select.select([second.stdout],[],[],5)[0]
                stdout=second.stdout.readline()
                assert json.loads(stdout)['kind']=='sshBusy'
            p.stdin.close()
            p.wait(timeout=5)
            p=sp.Popen(ssh, stdin=sp.PIPE, stdout=sp.PIPE, bufsize=0)
            send('hello',version=1,root=str(project))
            wait('sshHello')
            send('ready')
            for number in (101,102):
                req=json.loads(wait('approval',lambda m:str(number) in json.loads(m['data']).get('title','')))
                assert 'Fixture command' in req['title'],req
                send('approvalDecision',id=req['id'],data=req['options'][0]['value'])
            wait('state',lambda m:'Codex completed.' in m['data'])
            assert (project/'added.txt').exists()
            send('terminalOpen',tab='1')
            wait('terminalReady')
            send('terminalInput',key=str(project),tab='1',data='echo resume-$VELL_SESSION\r')
            wait('terminal', lambda m:b'resume-9591' in base64.b64decode(m['data']))
            print('SSH_RESUME_OK')
            for provider in ['claude','antigravity','opencode']:
                send('newChat',key=str(project))
                wait('state',lambda m:json.loads(m['data'])['selected']!=str(project))
                send('provider',data=provider)
                wait('state', lambda m:json.loads(m['data'])['projects'][-1]['provider']==provider)
                send('prompt',data='Check agent '+provider)
                question=json.loads(wait('approval',lambda m:json.loads(m['data']).get('options')))
                send('approvalDecision',id=question['id'],data=question['options'][0]['value'])
                wait('state',lambda m:'completed.' in str(json.loads(m['data'])['projects'][-1]['messages']))
                print('SSH_AGENT_OK',provider)
            send('newChat',key=str(project),branch='remote-task')
            state=json.loads(wait('state',lambda m:'-wt-remote-task' in m['data']))
            assert Path(state['projects'][-1]['root'],'main.txt').read_text()=='before\n'
            print('SSH_WORKSPACE_OK')
        finally:
            if p.poll() is None:
                send('sshEnd')
                p.stdout.read()
                p.wait(timeout=8)

def desktop(tmp):
    folder=tmp/'desktop'
    folder.mkdir()
    (folder/'main.txt').write_text('before\n')
    view=tmp/'view'
    shutil.copytree(repo/'view2',view)
    local, remote = port(), port()
    (view/'ssh_window.js').write_text((repo/'tests/ssh_window.js').read_text().replace('LOCAL_PORT',str(local)))
    (folder/'dev.py').write_text(f"""
from http.server import BaseHTTPRequestHandler,HTTPServer
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers['Host']=='127.0.0.1:{local}': print('FORWARDED')
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'Remote Vell')
server=HTTPServer(('127.0.0.1',{remote}),Handler)
print('READY')
server.serve_forever()
""")
    html=view/'index.html'
    html.write_text(html.read_text().replace('</head>', '<script defer src="ssh_window.js"></script></head>'))
    wrapper=tmp/'ssh'
    wrapper.write_text('#!/bin/sh\nexec '+shlex.quote(shutil.which('ssh'))+' -F '+shlex.quote(str(tmp/'config'))+' "$@"\n')
    wrapper.chmod(0o700)
    env={**os.environ,'PATH':str(tmp)+':'+os.environ['PATH'],'BLOOD_WORKSPACE_SMOKE':'1'}
    result=sp.run([binary,view,'--ssh-window','fixture',folder,f'{local}:{remote}'],env=env,timeout=35,text=True,stdout=sp.PIPE)
    assert 'SSH_WINDOW_OK' in result.stdout, result.stdout
    assert (folder/'received').read_text()=='Desktop edit\n'
    assert (folder/'added.txt').exists()
    print('SSH_WINDOW_OK')


def codex_turn(tmp):
    """Run the actual installed app-server against a private, deterministic model."""
    import threading
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    class Responses(BaseHTTPRequestHandler):
        def do_POST(self):
            assert b'verify transport' in self.rfile.read(int(self.headers['content-length']))
            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream')
            self.end_headers()
            message = dict(id='msg_1', type='message', role='assistant', status='completed',
                           content=[dict(type='output_text', text='VELL_CODEX_VERIFIED', annotations=[])])
            usage = dict(input_tokens=42, output_tokens=3, total_tokens=45)
            events = [
                ('response.created', dict(response=dict(id='resp_1', output=[]))),
                ('response.output_item.added', dict(output_index=0, item={**message, 'content': []})),
                ('response.output_text.delta', dict(item_id='msg_1', output_index=0, content_index=0, delta='VELL_CODEX_VERIFIED')),
                ('response.output_item.done', dict(output_index=0, item=message)),
                ('response.completed', dict(response=dict(id='resp_1', status='completed', output=[message], usage=usage))),
            ]
            for kind, fields in events:
                self.wfile.write(f"event: {kind}\ndata: {json.dumps(dict(type=kind, **fields))}\n\n".encode())
            self.wfile.flush()

    folder = tmp / 'codex-project'
    folder.mkdir()
    with ThreadingHTTPServer(('127.0.0.1', 0), Responses) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        (tmp/'.local/bin/codex').unlink()
        (tmp/'.local/bin/codex').symlink_to(shutil.which('codex'))
        (tmp/'.codex').mkdir(exist_ok=True)
        (tmp/'.codex/config.toml').write_text(f'''model_provider="fixture"
model="gpt-5"
check_for_update_on_startup=false
[model_providers.fixture]
name="Fixture"
base_url="http://127.0.0.1:{server.server_port}/v1"
wire_api="responses"
request_max_retries=0
stream_max_retries=0
''')
        with sp.Popen(['ssh','-T','-F',tmp/'config','fixture',command],
                      stdin=sp.PIPE,stdout=sp.PIPE,bufsize=0) as proc:
            try:
                for request in [dict(version=1,root=str(folder)),dict(op='ready'),dict(op='prompt',data='verify transport')]:
                    proc.stdin.write((json.dumps(request)+'\n').encode())
                deadline = time.monotonic() + 20
                while time.monotonic() < deadline and select.select([proc.stdout], [], [], max(0,deadline-time.monotonic()))[0]:
                    msg = json.loads(proc.stdout.readline())
                    if msg['kind'] != 'state':
                        continue
                    item = json.loads(msg['data'])['projects'][0]
                    if item['phase'] == 'finished':
                        assert 'VELL_CODEX_VERIFIED' in str(item['messages'])
                        print('SSH_CODEX_CLI_OK')
                        break
                else:
                    raise AssertionError('Codex did not complete the offline turn')
            finally:
                proc.communicate(b'{"op":"sshEnd"}\n',timeout=6)
                server.shutdown()

if __name__=='__main__':
    with tempfile.TemporaryDirectory(prefix='vell-',dir=Path.home()) as name:
        tmp=Path(name)
        project=setup(tmp)
        with sp.Popen([shutil.which('sshd'),'-D','-e','-f',tmp/'sshd']) as daemon:
            try:
                time.sleep(.25)
                assert daemon.poll() is None
                exercise(tmp, project)
                if os.getenv("VELL_TEST_GUI"): desktop(tmp)
                if os.getenv("VELL_TEST_CODEX"): codex_turn(tmp)
            finally:
                for folder in (project,tmp/'desktop',tmp/'codex-project'):
                    if not folder.exists(): continue
                    import hashlib
                    key=hashlib.sha256(str(folder.resolve()).encode()).hexdigest()
                    if (tmp/'.local/state/vell-ssh-v1'/key/'session.sock').exists():
                        sp.run(['ssh','-T','-F',tmp/'config','fixture',command],input=json.dumps(dict(version=1,root=str(folder)))+'\n{"op":"sshEnd"}\n',text=True,stdout=sp.DEVNULL,timeout=6)
                daemon.terminate()
