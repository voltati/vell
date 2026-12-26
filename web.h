#ifndef BLOODLINE_WEB_H
#define BLOODLINE_WEB_H
#include <glib.h>
#include <stdbool.h>
#include <stddef.h>

/* Remote control: serves view/ and a WebSocket on 127.0.0.1. Runs on the default GLib main context. */
typedef void (*WebSink)(const char *json, size_t length);
bool web_start(const char *view_dir, const char *state_dir, guint port, WebSink sink, GError **error);
void web_stop(void);
void web_broadcast(const char *json, size_t length);
const char *web_password(void); /* NULL while off */
#endif
