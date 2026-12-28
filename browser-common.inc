// Installed before application code. The buffer belongs to this document only.
static const char *capture_logs =
    "(()=>{const lines=[]; window.__veinLogs=lines;"
    "const add=(level,args)=>{try {const msg=args.map(x=>typeof x==='object' && x && !x.stack ? JSON.stringify(x) : String(x?.stack||x)).join(' ');"
    "lines.push(level+': '+msg.slice(0,1000)); if(lines.length>60) lines.shift()}catch{}};"
    "for(const k of ['log','info','debug','warn','error']){const orig=console[k].bind(console);console[k]=(...a)=>{orig(...a);add(k,a)}}"
    "addEventListener('error',e=>add('error',[e.message||'Resource failed',e.filename||e.target?.src||e.target?.href,e.lineno]),true);"
    "addEventListener('unhandledrejection',e=>add('rejection',[e.reason]));})();";

/* Agents use a dedicated tab through a socket only this user can reach; tools/browser_mcp.py talks to it. */
typedef struct {
    GSocketConnection *connection;
    GDataInputStream *input;
    unsigned waited, epoch;
    char *reply;
} Request;

static void sent(GObject *stream, GAsyncResult *result, gpointer data) {
    Request *request = data;
    g_output_stream_write_all_finish(G_OUTPUT_STREAM(stream), result, NULL, NULL);
    g_object_unref(request->input);
    g_object_unref(request->connection);
    g_free(request->reply);
    g_free(request);
}

static void answer(Request *request, bool ok, const char *text) {
    if (request->epoch != browser_epoch) { ok = false; text = "Browser session ended."; }
    g_autoptr(JsonBuilder) builder = json_builder_new();
    json_builder_begin_object(builder);
    json_builder_set_member_name(builder, "ok");
    json_builder_add_boolean_value(builder, ok);
    json_builder_set_member_name(builder, "text");
    json_builder_add_string_value(builder, text);
    json_builder_end_object(builder);
    g_autoptr(JsonNode) root = json_builder_get_root(builder);
    g_autofree char *json = json_to_string(root, FALSE);
    request->reply = g_strconcat(json, "\n", NULL);
    g_output_stream_write_all_async(g_io_stream_get_output_stream(G_IO_STREAM(request->connection)),
        request->reply, strlen(request->reply), G_PRIORITY_DEFAULT, NULL, sent, request);
}

/* A control's number is its place in this list; each call looks it up again, nothing is kept in the page. */
#define CONTROLS \
    "const found = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),textarea,select,[role=button],[role=link]')]" \
    ".filter(e => e.checkVisibility()).slice(0, 200);"

static const char *READ_PAGE =
    CONTROLS
    "const label = e => (e.getAttribute('aria-label') || e.innerText || e.placeholder || e.name || (e.type === 'password' ? '' : e.value) || '')"
    ".trim().replace(/\\s+/g, ' ').slice(0, 80);"
    "return `URL: ${location.href}\\nTitle: ${document.title}\\n\\n${(document.body?.innerText || '').slice(0, 12000)}\\n\\nControls:\\n`"
    " + found.map((e, i) => `[${i}] ${e.tagName.toLowerCase()}${e.type ? ' ' + e.type : ''} ${label(e)}`).join('\\n');";

static const char *PICK_SCRIPT =
        "window.cancelPick?.();return new Promise(done=>{"
        "const end=text=>{removeEventListener('click',click,true);removeEventListener('keydown',key,true);delete window.cancelPick;done(text)};"
        "const key=e=>{if(e.key==='Escape')end('')};window.cancelPick=()=>end('');"
        "const click=e=>{if(!e.isTrusted)return;e.preventDefault();e.stopImmediatePropagation();"
        "const el=e.target,r=el.getBoundingClientRect(),path=[];"
        "for(let n=el;n;n=n.parentElement){if(n.id){path.unshift('#'+CSS.escape(n.id));break}"
        "path.unshift(n.localName+(n.parentElement?':nth-child('+([...n.parentElement.children].indexOf(n)+1)+')':''))}"
        "end(JSON.stringify({page:location.origin+location.pathname,selector:path.join(' > '),"
        "label:(el.getAttribute('aria-label')||el.innerText||'').slice(0,120),width:Math.round(r.width),height:Math.round(r.height)}).slice(0,2048))};"
        "addEventListener('click',click,true);addEventListener('keydown',key,true)})";
static const char *ACTION_SCRIPT =
        CONTROLS
        "const e = found[ref];"
        "if (!e) return 'There is no control with that number. Read the page again.';"
        "e.scrollIntoView({block:'center',inline:'nearest'});"
        "const mark=e.animate([{outline:'3px solid #ff4141'},{outline:'3px solid #ff4141'}],900);"
#ifndef __APPLE__
        "await new Promise(r=>setTimeout(r,250));"
#endif
        "if (!typing) { e.click(); return ''; }"
        "if (!('value' in e)) return 'That is not a field.';"
        "e.focus();"
        "Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, text);"
        "e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));"
        "if (submit) { if (e.form) e.form.requestSubmit(); else e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }"
        "return '';";
