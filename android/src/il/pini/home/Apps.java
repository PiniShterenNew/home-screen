package il.pini.home;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import org.json.JSONArray;
import org.json.JSONObject;

/** Every app on this box that is made for a television, with its own picture. */
final class Apps {
    private Apps() {}

    /** The phone gets wide pictures only, on a plain ground where an app has just an icon. */
    static JSONArray list(Context context, int width, int height, boolean keepIcons) {
        PackageManager pm = context.getPackageManager();
        JSONArray out = new JSONArray();
        for (ResolveInfo found : pm.queryIntentActivities(
                new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER), 0)) {
            ActivityInfo a = found.activityInfo;
            if (a.packageName.equals(context.getPackageName())) continue;
            try {
                Drawable banner = a.loadBanner(pm);
                if (banner == null) banner = a.applicationInfo.loadBanner(pm);
                String image = banner != null ? image(banner, width, height, 0)
                        : keepIcons ? image(found.loadIcon(pm), height, height, 0)
                        : image(found.loadIcon(pm), width, height, height / 6);
                out.put(new JSONObject()
                        .put("id", a.packageName)
                        .put("label", found.loadLabel(pm).toString())
                        .put("banner", banner != null)
                        .put("image", image));
            } catch (Exception ignored) {
                // an app whose picture will not load is left out
            }
        }
        return out;
    }

    static void open(Context context, String id) {
        Intent app = context.getPackageManager().getLeanbackLaunchIntentForPackage(id);
        if (app != null) context.startActivity(app.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    private static String image(Drawable drawable, int width, int height, int margin) {
        Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        if (margin > 0) canvas.drawColor(0xFF24394C);
        int side = height - 2 * margin, left = margin > 0 ? (width - side) / 2 : 0;
        drawable.setBounds(left, margin, margin > 0 ? left + side : width, height - margin);
        drawable.draw(canvas);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        bitmap.compress(Bitmap.CompressFormat.WEBP, 82, bytes);
        return "data:image/webp;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP);
    }
}
