/* Runs web.c alone: every accepted message is echoed back. SIGUSR2 switches Remote off. */
#include <glib-unix.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "../web.h"

static void sink(const char *json, size_t length) {
    const char *secret = "{\"kind\":\"terminalData\",\"data\":\"secret\"}";
    web_broadcast(secret, strlen(secret));
    web_broadcast(json, length);
}

static gboolean off(gpointer unused) {
    (void)unused;
    web_stop();
    return G_SOURCE_CONTINUE;
}

int main(int argc, char **argv) {
    if (argc != 4) return 2;
    GError *error = NULL;
    if (!web_start(argv[1], argv[2], (guint)atoi(argv[3]), sink, &error)) {
        fprintf(stderr, "%s\n", error->message);
        return 1;
    }
    g_unix_signal_add(SIGUSR2, off, NULL);
    puts("ready");
    fflush(stdout);
    g_main_loop_run(g_main_loop_new(NULL, FALSE));
    return 0;
}
