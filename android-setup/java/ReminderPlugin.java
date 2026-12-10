package com.mbedilsah.gelisimtakip;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

/** Uygulama ↔ yerel hatırlatıcı köprüsü ("Kıldım" uygulamayı açmadan işaretlesin diye). */
@CapacitorPlugin(name = "Reminders")
public class ReminderPlugin extends Plugin {

    /** list: [{id, at(ms), title, body, kind:'p'|'h'|'', date, i, hid, label}] — eski liste silinir. */
    @PluginMethod
    public void schedule(PluginCall call) {
        try {
            JSONArray list = new JSONArray(call.getString("list", "[]"));
            int n = ReminderReceiver.replaceAll(getContext(), list);
            JSObject r = new JSObject();
            r.put("count", n);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("liste okunamadı: " + e.getMessage());
        }
    }

    /** Son hatırlatma titreşimini denemek için hemen bir bildirim gösterir. */
    @PluginMethod
    public void test(PluginCall call) {
        try {
            JSONObject r = new JSONObject();
            r.put("title", "Son hatırlatma (deneme)");
            r.put("body", "Vakit çıkmadan gelen son hatırlatma bu titreşimle gelecek.");
            r.put("vib", call.getString("vib", "long"));
            ReminderReceiver.show(getContext(), r, 9990);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    /** Kurulu hatırlatma sayısı ve sıradaki. */
    @PluginMethod
    public void status(PluginCall call) {
        JSONArray list = ReminderReceiver.readList(getContext());
        long now = System.currentTimeMillis();
        int count = 0;
        JSONObject next = null;
        for (int k = 0; k < list.length(); k++) {
            JSONObject o = list.optJSONObject(k);
            if (o == null || o.optLong("at") <= now) continue;
            count++;
            if (next == null || o.optLong("at") < next.optLong("at")) next = o;
        }
        JSObject r = new JSObject();
        r.put("count", count);
        if (next != null) {
            r.put("nextAt", next.optLong("at"));
            r.put("nextTitle", next.optString("title"));
        }
        call.resolve(r);
    }
}
