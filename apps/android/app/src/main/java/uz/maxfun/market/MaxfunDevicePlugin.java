package uz.maxfun.market;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name="MaxfunDevice", permissions={
    @Permission(alias="notifications", strings={Manifest.permission.POST_NOTIFICATIONS}),
    @Permission(alias="location", strings={Manifest.permission.ACCESS_COARSE_LOCATION})
})
public class MaxfunDevicePlugin extends Plugin {
    private static final String KEY = "maxfun-session-v1";
    private static final String VALUE = "session-ciphertext";

    private SharedPreferences store() {
        return getContext().getSharedPreferences("maxfun-device", android.content.Context.MODE_PRIVATE);
    }
    private SecretKey key() throws Exception {
        KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
        keys.load(null);
        java.security.Key current = keys.getKey(KEY, null);
        if (current instanceof SecretKey) return (SecretKey)current;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }
    @PluginMethod public void saveSession(PluginCall call) {
        String token = call.getString("token");
        if (token == null || !token.matches("[a-f0-9]{64}")) { call.reject("invalid_session"); return; }
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key());
            byte[] data = cipher.doFinal(token.getBytes(StandardCharsets.UTF_8));
            String packed = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + "." + Base64.encodeToString(data, Base64.NO_WRAP);
            if (!store().edit().putString(VALUE, packed).commit()) { call.reject("session_storage_unavailable"); return; }
            call.resolve();
        } catch (Exception ignored) { call.reject("session_storage_unavailable"); }
    }
    @PluginMethod public void loadSession(PluginCall call) {
        JSObject result = new JSObject();
        try {
            String packed = store().getString(VALUE, null);
            if (packed != null) {
                String[] parts = packed.split("\\.", 2);
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
                result.put("token", new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) { store().edit().remove(VALUE).apply(); }
        call.resolve(result);
    }
    @PluginMethod public void clearSession(PluginCall call) {
        store().edit().remove(VALUE).apply();
        call.resolve();
    }
    @PluginMethod public void openTelegram(PluginCall call) {
        String raw = call.getString("url");
        if (raw == null || !raw.matches("https://t\\.me/[A-Za-z0-9_]{5,32}\\?start=app_[A-Za-z0-9_-]{32}")) {
            call.reject("invalid_telegram_link"); return;
        }
        try { getActivity().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(raw))); call.resolve(); }
        catch (Exception ignored) { call.reject("telegram_not_available"); }
    }
    @PluginMethod public void requestOptional(PluginCall call) {
        String kind = call.getString("kind", "");
        if (!kind.equals("notifications") && !kind.equals("location")) { call.reject("unknown_permission"); return; }
        if (kind.equals("notifications") && Build.VERSION.SDK_INT < 33) {
            JSObject data = new JSObject(); data.put("state", "system_default"); call.resolve(data); return;
        }
        if (getPermissionState(kind) == PermissionState.GRANTED) { optionalResult(call); return; }
        requestPermissionForAlias(kind, call, "optionalResult");
    }
    @PermissionCallback private void optionalResult(PluginCall call) {
        JSObject result = new JSObject();
        result.put("state", getPermissionState(call.getString("kind", "")).toString());
        call.resolve(result);
    }
}
