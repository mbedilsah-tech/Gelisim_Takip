package com.mbedilsah.gelisimtakip;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.widget.Toast;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * "Kıldın mı?" ve opsiyonel hedef hatırlatmaları.
 * Bildirimdeki "Kıldım ✅" / "Yaptım ★" düğmesi uygulamayı AÇMADAN işaretler:
 * işaret widget'ın "pending" listesine yazılır, uygulama açılınca kayıtlara aktarılır.
 */
public class ReminderReceiver extends BroadcastReceiver {

    static final String PREFS = "gelisim_reminders";
    static final String ACTION_FIRE = "com.mbedilsah.gelisimtakip.REMINDER_FIRE";
    static final String ACTION_DONE = "com.mbedilsah.gelisimtakip.REMINDER_DONE";
    static final String CHANNEL = "hatirlatma";
    // Son hatırlatma için daha uzun titreşimli kanallar (Android'de titreşim kanala bağlıdır)
    static final String CH_LONG = "son_hatirlatma_uzun";
    static final String CH_XLONG = "son_hatirlatma_cok_uzun";
    static final long[] VIB_LONG = {0, 700, 250, 700, 250, 1200};                    // ~3 sn
    static final long[] VIB_XLONG = {0, 1000, 300, 1000, 300, 1000, 300, 2000};      // ~6 sn
    static final int NOTIF_BASE = 20000, ALARM_BASE = 40000, DONE_BASE = 60000;

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent.getAction();
        int id = intent.getIntExtra("id", -1);
        if (ACTION_FIRE.equals(action)) fire(ctx, id);
        else if (ACTION_DONE.equals(action)) done(ctx, id);
    }

    // ---------- Liste ----------
    static JSONArray readList(Context ctx) {
        try {
            return new JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("list", "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static void writeList(Context ctx, JSONArray list) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("list", list.toString()).apply();
    }

    static JSONObject find(JSONArray list, int id) {
        for (int k = 0; k < list.length(); k++) {
            JSONObject o = list.optJSONObject(k);
            if (o != null && o.optInt("id", -2) == id) return o;
        }
        return null;
    }

    // ---------- Alarmlar ----------
    static PendingIntent alarmIntent(Context ctx, int id, int flags) {
        Intent i = new Intent(ctx, ReminderReceiver.class);
        i.setAction(ACTION_FIRE);
        i.putExtra("id", id);
        return PendingIntent.getBroadcast(ctx, ALARM_BASE + id, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    static void cancelAlarms(Context ctx, JSONArray list) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        for (int k = 0; k < list.length(); k++) {
            JSONObject o = list.optJSONObject(k);
            if (o == null) continue;
            PendingIntent pi = alarmIntent(ctx, o.optInt("id"), PendingIntent.FLAG_NO_CREATE);
            if (pi != null) { am.cancel(pi); pi.cancel(); }
        }
    }

    static int setAlarms(Context ctx, JSONArray list) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        long now = System.currentTimeMillis();
        int n = 0;
        for (int k = 0; k < list.length(); k++) {
            JSONObject o = list.optJSONObject(k);
            if (o == null) continue;
            long at = o.optLong("at", 0);
            if (at <= now) continue;
            PendingIntent pi = alarmIntent(ctx, o.optInt("id"), PendingIntent.FLAG_UPDATE_CURRENT);
            try {
                if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                n++;
            } catch (Exception e) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                n++;
            }
        }
        return n;
    }

    /** Yeni listeyi kurar (eskisini iptal eder). */
    static int replaceAll(Context ctx, JSONArray list) {
        cancelAlarms(ctx, readList(ctx));
        writeList(ctx, list);
        return setAlarms(ctx, list);
    }

    // ---------- Bildirim ----------
    static void ensureChannel(Context ctx) {
        ensureChannel(ctx, CHANNEL, "Namaz ve hedef hatırlatmaları", "Ezan öncesi, kıldın mı ve opsiyonel hedef hatırlatmaları", null);
    }

    static void ensureChannel(Context ctx, String id, String name, String desc, long[] pattern) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm.getNotificationChannel(id) != null) return;
        NotificationChannel ch = new NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription(desc);
        ch.enableVibration(true);
        if (pattern != null) ch.setVibrationPattern(pattern);
        nm.createNotificationChannel(ch);
    }

    /** vib: '' | 'normal' | 'long' | 'xlong' → kanal ve titreşim deseni */
    static String channelFor(Context ctx, String vib) {
        if ("xlong".equals(vib)) {
            ensureChannel(ctx, CH_XLONG, "Son hatırlatma (çok uzun titreşim)", "Vakit çıkmadan son hatırlatma", VIB_XLONG);
            return CH_XLONG;
        }
        if ("long".equals(vib)) {
            ensureChannel(ctx, CH_LONG, "Son hatırlatma (uzun titreşim)", "Vakit çıkmadan son hatırlatma", VIB_LONG);
            return CH_LONG;
        }
        ensureChannel(ctx);
        return CHANNEL;
    }

    static boolean alreadyDone(Context ctx, JSONObject r) {
        try {
            String date = r.optString("date");
            String kind = r.optString("kind");
            SharedPreferences w = ctx.getSharedPreferences(GelisimWidget.PREFS, Context.MODE_PRIVATE);
            if ("p".equals(kind)) {
                JSONObject data = GelisimWidget.readData(ctx);
                JSONObject day = data == null ? null : data.getJSONObject("days").optJSONObject(date);
                if (day != null && day.getJSONArray("p").optInt(r.optInt("i"), 0) == 1) return true;
            }
            JSONArray pending = new JSONArray(w.getString("pending", "[]"));
            for (int k = 0; k < pending.length(); k++) {
                JSONObject it = pending.optJSONObject(k);
                if (it == null || !date.equals(it.optString("date"))) continue;
                String ik = it.optString("kind", "p");
                if ("p".equals(kind) && "p".equals(ik) && it.optInt("i") == r.optInt("i")) return it.optInt("val") == 1;
                if ("h".equals(kind) && "h".equals(ik) && r.optString("hid").equals(it.optString("id"))) return it.optInt("val") == 1;
            }
        } catch (Exception ignored) { }
        return false;
    }

    static void fire(Context ctx, int id) {
        JSONObject r = find(readList(ctx), id);
        if (r == null || alreadyDone(ctx, r)) return;
        show(ctx, r, id);
    }

    static void show(Context ctx, JSONObject r, int id) {
        String vib = r.optString("vib", "");
        String channel = channelFor(ctx, vib);

        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(ctx, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, channel)
            .setSmallIcon(R.drawable.ic_stat_notify)
            .setColor(0xFF1F6B52)
            .setContentTitle(r.optString("title"))
            .setContentText(r.optString("body"))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(r.optString("body")))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(openPi);
        if ("xlong".equals(vib)) b.setVibrate(VIB_XLONG);        // Android 7 ve öncesi için
        else if ("long".equals(vib)) b.setVibrate(VIB_LONG);

        String kind = r.optString("kind", "");
        if (!kind.isEmpty()) {
            Intent doneI = new Intent(ctx, ReminderReceiver.class);
            doneI.setAction(ACTION_DONE);
            doneI.putExtra("id", id);
            PendingIntent donePi = PendingIntent.getBroadcast(ctx, DONE_BASE + id, doneI, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            b.addAction(0, "p".equals(kind) ? "Kıldım ✅" : "Yaptım ★", donePi);
        }
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            nm.notify(NOTIF_BASE + id, b.build());
        } catch (Exception ignored) { }
    }

    static void done(Context ctx, int id) {
        JSONArray list = readList(ctx);
        JSONObject r = find(list, id);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(NOTIF_BASE + id);
        if (r == null) return;
        String kind = r.optString("kind");
        String date = r.optString("date");
        try {
            JSONObject item = new JSONObject();
            item.put("date", date);
            item.put("kind", kind);
            if ("p".equals(kind)) item.put("i", r.optInt("i"));
            else item.put("id", r.optString("hid"));
            item.put("val", 1);
            item.put("at", System.currentTimeMillis());
            item.put("src", "bildirim");
            GelisimWidget.addPending(ctx, item);
            if ("p".equals(kind)) GelisimWidget.setDone(ctx, date, r.optInt("i"));
        } catch (Exception ignored) { }

        // Aynı namaz/hedef için kalan hatırlatmaları kaldır (ör. "son hatırlatma")
        JSONArray keep = new JSONArray(), drop = new JSONArray();
        for (int k = 0; k < list.length(); k++) {
            JSONObject o = list.optJSONObject(k);
            if (o == null) continue;
            boolean same = date.equals(o.optString("date")) && kind.equals(o.optString("kind"))
                && ("p".equals(kind) ? o.optInt("i", -1) == r.optInt("i") : r.optString("hid").equals(o.optString("hid")));
            if (same) { drop.put(o); nm.cancel(NOTIF_BASE + o.optInt("id")); } else keep.put(o);
        }
        cancelAlarms(ctx, drop);
        writeList(ctx, keep);
        GelisimWidget.refreshAll(ctx);
        try {
            Toast.makeText(ctx, r.optString("label", "Namaz") + " işaretlendi ✅", Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) { }
    }
}
