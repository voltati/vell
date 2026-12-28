/* Vell SSH v1. The SSH channel carries one JSON object per line. Only the
 * transport changes: the child table, GLib watches and Blood dispatcher stay. */
static bool ssh_backend, ssh_window;
static GString *ssh_input;

#include <sys/socket.h>
#include <sys/un.h>
#include <poll.h>

/* One GLib backend per canonical directory, one attached GUI. The short-lived
 * SSH command only relays bytes. No network listener and no credential file. */
static int ssh_peer = -1, ssh_listener = -1;
static guint ssh_expiry;
static char *ssh_socket_path;

static bool ssh_write_all(int fd, const char *data, size_t length) {
    while (length) {
        ssize_t n = write(fd, data, length);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) return false;
        data += n;
        length -= n;
    }
    return true;
}

static void ssh_relay(int fd) {
    struct pollfd ends[] = {{STDIN_FILENO, POLLIN, 0}, {fd, POLLIN, 0}};
    char data[32768];
    for (;;) {
        if (poll(ends, 2, -1) < 0) { if (errno == EINTR) continue; _exit(1); }
        for (int i=0; i<2; ++i) {
            if (!ends[i].revents) continue;
            ssize_t n = read(ends[i].fd, data, sizeof data);
            if (n < 0 && errno == EINTR) continue;
            if (n <= 0 || !ssh_write_all(i ? STDOUT_FILENO : fd, data, n)) _exit(0);
        }
    }
}

static gboolean ssh_expire(gpointer unused) {
    (void)unused;
    closed = true;
    return G_SOURCE_REMOVE;
}

static void ssh_detach(void) {
    close(ssh_peer);
    ssh_peer = -1;
    g_string_truncate(ssh_input, 0);
    ssh_expiry = g_timeout_add_seconds(300, ssh_expire, NULL);
}

static gboolean ssh_read(gint fd, GIOCondition condition, gpointer unused);
static void ssh_attach(int fd) {
    if (ssh_expiry) { g_source_remove(ssh_expiry); ssh_expiry = 0; }
    ssh_peer = fd;
    fcntl(fd, F_SETFD, FD_CLOEXEC);
    struct timeval limit = {.tv_sec=10};
    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &limit, sizeof limit);
    g_unix_fd_add(fd, G_IO_IN | G_IO_HUP | G_IO_ERR, ssh_read, NULL);
}

static gboolean ssh_accept(gint fd, GIOCondition condition, gpointer unused) {
    (void)condition; (void)unused;
    int peer = accept(fd, NULL, NULL);
    if (peer < 0) return G_SOURCE_CONTINUE;
    if (ssh_peer >= 0) {
        const char busy[] = "{\"kind\":\"sshBusy\"}\n";
        ssh_write_all(peer, busy, sizeof busy-1);
        close(peer);
    } else {
        ssh_attach(peer);
        const char hello[] = "{\"kind\":\"sshHello\",\"data\":\"1\"}\n";
        ssh_write_all(peer, hello, sizeof hello-1);
    }
    return G_SOURCE_CONTINUE;
}

static bool ssh_session(const char *state, const char *root) {
    struct stat st;
    if (g_mkdir_with_parents(state, 0700) || lstat(state,&st) || !S_ISDIR(st.st_mode) ||
        st.st_uid != geteuid() || (st.st_mode & 077) || chdir(state)) return false;
    /* Relative AF_UNIX address also works with long home directories on macOS. */
    struct sockaddr_un address = {.sun_family=AF_UNIX, .sun_path="session.sock"};
    int lock = open("transport.lock",O_CREAT|O_RDWR|O_CLOEXEC|O_NOFOLLOW,0600);
    if (lock < 0) return false;
    ssh_listener = socket(AF_UNIX, SOCK_STREAM, 0);
    if (ssh_listener < 0) return false;
    if (flock(lock,LOCK_EX|LOCK_NB)) {
        if (connect(ssh_listener,(struct sockaddr *)&address,sizeof address)) return false;
        ssh_relay(ssh_listener);
    }
    fcntl(ssh_listener,F_SETFD,FD_CLOEXEC);
    unlink(address.sun_path);
    if (bind(ssh_listener,(struct sockaddr *)&address,sizeof address) || listen(ssh_listener,4)) return false;
    ssh_socket_path = g_build_filename(state,address.sun_path,NULL);
    int pair[2];
    if (socketpair(AF_UNIX,SOCK_STREAM,0,pair) || chdir(root)) return false;
    pid_t pid = fork();
    if (pid < 0) return false;
    if (pid) {
        close(ssh_listener);
        close(lock);
        close(pair[1]);
        ssh_relay(pair[0]);
    }
    if (setsid() < 0) _exit(1);
    int nullfd = open("/dev/null", O_RDWR);
    if (nullfd < 0) _exit(1);
    for (int i=0; i<3; i++) if (dup2(nullfd,i) < 0) _exit(1);
    close(nullfd);
    ssh_attach(pair[1]);
    close(pair[0]);
    g_unix_fd_add(ssh_listener,G_IO_IN,ssh_accept,NULL);
    return true;
}

static gboolean ssh_read(gint fd, GIOCondition condition, gpointer unused) {
    (void)condition; (void)unused;
    char chunk[16384];
    ssize_t n = read(fd, chunk, sizeof chunk);
    if (n < 0 && (errno == EINTR || errno == EAGAIN)) return G_SOURCE_CONTINUE;
    if (n <= 0 || memchr(chunk, 0, n)) { ssh_detach(); return G_SOURCE_REMOVE; }
    g_string_append_len(ssh_input, chunk, n);
    char *end;
    while ((end = memchr(ssh_input->str, '\n', ssh_input->len))) {
        size_t len = end - ssh_input->str;
        if (len >= MAX_EVENT || !g_utf8_validate(ssh_input->str, len, NULL)) {
            ssh_detach(); return G_SOURCE_REMOVE;
        }
        // Encode nested input as data so it cannot impersonate a native callback.
        event("sshRequest", "", ssh_input->str, len);
        g_string_erase(ssh_input, 0, len + 1);
    }
    if (ssh_input->len >= MAX_EVENT) { ssh_detach(); return G_SOURCE_REMOVE; }
    return G_SOURCE_CONTINUE;
}

static void ssh_display(const char *json, size_t length) {
    if (ssh_peer >= 0 && (!ssh_write_all(ssh_peer, json, length) || !ssh_write_all(ssh_peer, "\n", 1)))
        shutdown(ssh_peer, SHUT_RDWR);
}

int32_t bw_ssh_init(int32_t backend) {
    if (!backend) { ssh_window = true; return 1; }
    ssh_backend = true;
    signal(SIGPIPE, SIG_IGN);
    umask(077);
    char hello[16384];
    setvbuf(stdin, NULL, _IONBF, 0);
    if (!fgets(hello, sizeof hello, stdin) || !strchr(hello, '\n')) return 0;
    g_autoptr(JsonParser) parser = json_parser_new();
    if (!json_parser_load_from_data(parser, hello, -1, NULL) ||
        !JSON_NODE_HOLDS_OBJECT(json_parser_get_root(parser))) return 0;
    JsonObject *msg = json_node_get_object(json_parser_get_root(parser));
    const char *path = json_object_get_string_member_with_default(msg, "root", "");
    if (json_object_get_int_member_with_default(msg, "version", 0) != 1 || path[0] != '/') return 0;
    g_autofree char *root = realpath(path, NULL);
    if (!root || !strcmp(root, "/") || chdir(root) || access(root, R_OK | X_OK)) return 0;
    g_autofree char *id = g_compute_checksum_for_string(G_CHECKSUM_SHA256, root, -1);
    g_autofree char *state = g_build_filename(g_get_home_dir(), ".local", "state", "vell-ssh-v1", id, NULL);
    g_autofree char *bin = g_strdup_printf("%s/.local/bin:%s/.opencode/bin:%s/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:%s",
        g_get_home_dir(), g_get_home_dir(), g_get_home_dir(), g_getenv("PATH") ?: "/usr/bin:/bin");
    g_setenv("PATH", bin, TRUE);
    g_setenv("BLOOD_WORKSPACE_STATE", state, TRUE);
    g_setenv("VELL_SSH_ROOT", root, TRUE);
    g_unsetenv("VEIN_BROWSER_SOCKET");
    g_unsetenv("BLOOD_WORKSPACE_SMOKE");
    children = g_hash_table_new(g_str_hash, g_str_equal);
    ssh_input = g_string_new(NULL);
    return ssh_session(state, root);
}
