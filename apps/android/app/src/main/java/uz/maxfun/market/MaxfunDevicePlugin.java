package uz.maxfun.market;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import java.security.MessageDigest;
import android.net.Uri;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Handler;
import android.os.Looper;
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
    @PluginMethod public void openApkUpdate(PluginCall call) {
        String raw = call.getString("url");
        if (raw == null || !raw.matches("https://github\\.com/muxfunmarket-sudo/maxfun/releases/download/maxfun-android-preview-[a-f0-9]{9}/MAXFUN-v[0-9]+\\.[0-9]+\\.[0-9]+\\.apk")) {
            call.reject("invalid_update_url"); return;
        }
        try { getActivity().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(raw))); call.resolve(); }
        catch (Exception ignored) { call.reject("update_browser_unavailable"); }
    }
    @SuppressWarnings("deprecation")
    @PluginMethod public void getSignerFingerprint(PluginCall call) {
        JSObject result = new JSObject();
        try {
            PackageManager manager = getContext().getPackageManager();
            String app = getContext().getPackageName();
            Signature[] signers;
            if (Build.VERSION.SDK_INT >= 28) {
                PackageInfo info = manager.getPackageInfo(app, PackageManager.GET_SIGNING_CERTIFICATES);
                signers = info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners();
            } else {
                signers = manager.getPackageInfo(app, PackageManager.GET_SIGNATURES).signatures;
            }
            if (signers != null && signers.length == 1) {
                byte[] digest = MessageDigest.getInstance("SHA-256").digest(signers[0].toByteArray());
                StringBuilder hex = new StringBuilder();
                for (byte b : digest) hex.append(String.format(java.util.Locale.ROOT, "%02x", b & 255));
                result.put("sha256", hex.toString());
            }
        } catch (Exception ignored) { }
        call.resolve(result);
    }
    private final Handler locationHandler = new Handler(Looper.getMainLooper());
    private Runnable finishLocation;
    private LocationListener activeLocationListener;

    @PluginMethod public void getForegroundLocation(PluginCall call) {
        if (getPermissionState("location") == PermissionState.GRANTED) {
            locationPermissionResult(call);
        } else {
            requestPermissionForAlias("location", call, "locationPermissionResult");
        }
    }

    @PermissionCallback private void locationPermissionResult(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("location_permission_denied");
            return;
        }
        locationHandler.post(() -> locateOnce(call));
    }

    @SuppressWarnings("MissingPermission")
    private void locateOnce(PluginCall call) {
        if (finishLocation != null) finishLocation.run();
        if (!getActivity().getLifecycle().getCurrentState().isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED)) { call.reject("location_unavailable"); return; }
        LocationManager manager = getContext().getSystemService(LocationManager.class);
        if (manager == null) { call.reject("location_unavailable"); return; }
        LocationListener listener = new LocationListener() {
            @Override public void onLocationChanged(android.location.Location point) {
                if (activeLocationListener != this) return;
                cleanUpLocation(manager, this);
                JSObject result = new JSObject();
                result.put("lat", point.getLatitude());
                result.put("lng", point.getLongitude());
                call.resolve(result);
            }
            @Override public void onProviderEnabled(String provider) {}
            @Override public void onProviderDisabled(String provider) {}
            @Override public void onStatusChanged(String provider, int status, android.os.Bundle extras) {}
        };
        try {
            // Network and fused providers can work with approximate foreground permission.
            boolean requested = false;
            for (String provider : new String[]{"fused", LocationManager.NETWORK_PROVIDER}) {
                if (!manager.isProviderEnabled(provider)) continue;
                try {
                    manager.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper());
                    requested = true;
                } catch (IllegalArgumentException | SecurityException ignored) {}
            }
            if (!requested) { call.reject("location_unavailable"); return; }
            activeLocationListener = listener;
            finishLocation = () -> {
                cleanUpLocation(manager, listener);
                call.reject("location_unavailable");
            };
            locationHandler.postDelayed(finishLocation, 10000L);
        } catch (RuntimeException ignored) {
            cleanUpLocation(manager, listener);
            call.reject("location_unavailable");
        }
    }

    private void cleanUpLocation(LocationManager manager, LocationListener listener) {
        if (finishLocation != null) locationHandler.removeCallbacks(finishLocation);
        finishLocation = null;
        activeLocationListener = null;
        try { manager.removeUpdates(listener); } catch (RuntimeException ignored) {}
    }

    @Override protected void handleOnPause() {
        if (finishLocation != null) finishLocation.run();
        super.handleOnPause();
    }

    @PluginMethod public void getOptionalPermissionStates(PluginCall call) {
        JSObject data = new JSObject();
        data.put("location", getPermissionState("location").toString());
        data.put("notifications", Build.VERSION.SDK_INT < 33 ? "system_default" : getPermissionState("notifications").toString());
        call.resolve(data);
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
