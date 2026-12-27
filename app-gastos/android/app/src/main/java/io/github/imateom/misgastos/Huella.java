package io.github.imateom.misgastos;

import android.content.Context;
import android.content.SharedPreferences;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Guarda un secreto que Android solo descifra después de reconocer la huella o el rostro.
 * La llave vive en el almacén de llaves del teléfono y se anula si alguien registra otra huella.
 */
@CapacitorPlugin(name = "Huella")
public class Huella extends Plugin {

    private static final String LLAVE = "mis-gastos";
    private static final int GCM = 128;

    private interface Trabajo {
        void hacer(Cipher cifrador) throws Exception;
    }

    private SharedPreferences caja() {
        return getContext().getSharedPreferences("huella", Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void disponible(PluginCall call) {
        boolean si = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            BiometricManager b = getContext().getSystemService(BiometricManager.class);
            si = b != null && b.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS;
        }
        call.resolve(new JSObject().put("si", si));
    }

    @PluginMethod
    public void guardar(PluginCall call) {
        String secreto = call.getString("secreto");
        if (secreto == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            call.reject("no disponible");
            return;
        }
        try {
            KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            g.init(
                new KeyGenParameterSpec.Builder(LLAVE, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .setUserAuthenticationRequired(true)
                    .setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
                    .setInvalidatedByBiometricEnrollment(true)
                    .build()
            );
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, g.generateKey());
            pedir(call, c, (listo) -> {
                byte[] cifrado = listo.doFinal(Base64.decode(secreto, Base64.NO_WRAP));
                caja().edit().putString("iv", Base64.encodeToString(listo.getIV(), Base64.NO_WRAP)).putString("secreto", Base64.encodeToString(cifrado, Base64.NO_WRAP)).commit();
                call.resolve();
            });
        } catch (Exception e) {
            call.reject("fallo", e);
        }
    }

    @PluginMethod
    public void leer(PluginCall call) {
        String iv = caja().getString("iv", null), cifrado = caja().getString("secreto", null);
        if (iv == null || cifrado == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            call.reject("no hay");
            return;
        }
        try {
            KeyStore almacen = KeyStore.getInstance("AndroidKeyStore");
            almacen.load(null);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, (SecretKey) almacen.getKey(LLAVE, null), new GCMParameterSpec(GCM, Base64.decode(iv, Base64.NO_WRAP)));
            pedir(call, c, (listo) ->
                call.resolve(new JSObject().put("secreto", Base64.encodeToString(listo.doFinal(Base64.decode(cifrado, Base64.NO_WRAP)), Base64.NO_WRAP)))
            );
        } catch (Exception e) {
            // También llega aquí si se registró otra huella: hay que entrar con la contraseña y activarla de nuevo.
            call.reject("anulada", "ANULADA", e);
        }
    }

    @PluginMethod
    public void borrar(PluginCall call) {
        caja().edit().clear().commit();
        try {
            KeyStore almacen = KeyStore.getInstance("AndroidKeyStore");
            almacen.load(null);
            almacen.deleteEntry(LLAVE);
        } catch (Exception e) {
            // Sin el secreto guardado, la llave que quede no abre nada.
        }
        call.resolve();
    }

    @RequiresApi(Build.VERSION_CODES.R)
    private void pedir(PluginCall call, Cipher c, Trabajo trabajo) {
        getActivity().runOnUiThread(() ->
            new BiometricPrompt.Builder(getActivity())
                .setTitle("Mis gastos")
                .setSubtitle("Confirma que eres tú")
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                .setNegativeButton("Cancelar", getContext().getMainExecutor(), (d, w) -> call.reject("cancelado"))
                .build()
                .authenticate(
                    new BiometricPrompt.CryptoObject(c),
                    new CancellationSignal(),
                    getContext().getMainExecutor(),
                    new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                            try {
                                trabajo.hacer(r.getCryptoObject().getCipher());
                            } catch (Exception e) {
                                call.reject("fallo", e);
                            }
                        }

                        @Override
                        public void onAuthenticationError(int codigo, CharSequence texto) {
                            call.reject("cancelado");
                        }
                    }
                )
        );
    }
}
