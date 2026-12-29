package io.github.imateom.misgastos;

import android.accounts.Account;
import android.app.Activity;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;

/** Pide a Android el permiso de solo lectura de Gmail. Android reconoce a la app por su nombre y su firma. */
@CapacitorPlugin(name = "Google")
public class Google extends Plugin {

    private static final Scope LEER = new Scope("https://www.googleapis.com/auth/gmail.readonly");
    private ActivityResultLauncher<IntentSenderRequest> pantalla;
    private PluginCall espera;

    @Override
    public void load() {
        pantalla = getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), (r) -> {
            PluginCall call = espera;
            espera = null;
            if (call == null) return;
            if (r.getResultCode() != Activity.RESULT_OK) {
                call.reject("cancelado", "CANCELADO");
                return;
            }
            try {
                entregar(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(r.getData()));
            } catch (ApiException e) {
                fallar(call, e);
            }
        });
    }

    @PluginMethod
    public void pedir(PluginCall call) {
        String correo = call.getString("correo");
        boolean preguntar = Boolean.TRUE.equals(call.getBoolean("preguntar", false));
        AuthorizationRequest.Builder b = AuthorizationRequest.builder().setRequestedScopes(Collections.singletonList(LEER));
        if (correo != null) b.setAccount(new Account(correo, "com.google"));
        Identity.getAuthorizationClient(getActivity())
            .authorize(b.build())
            .addOnSuccessListener((r) -> {
                if (!r.hasResolution()) {
                    entregar(call, r);
                } else if (!preguntar) {
                    call.reject("falta permiso", "PERMISO");
                } else if (espera != null) {
                    call.reject("ya se está pidiendo", "CANCELADO");
                } else {
                    espera = call;
                    pantalla.launch(new IntentSenderRequest.Builder(r.getPendingIntent().getIntentSender()).build());
                }
            })
            .addOnFailureListener((e) -> fallar(call, e));
    }

    /** Android guarda una copia del permiso: si Gmail ya no lo acepta, hay que tirarla. */
    @PluginMethod
    public void descartar(PluginCall call) {
        String permiso = call.getString("permiso");
        if (permiso == null) {
            call.resolve();
            return;
        }
        Identity.getAuthorizationClient(getActivity())
            .clearToken(ClearTokenRequest.builder().setToken(permiso).build())
            .addOnCompleteListener((t) -> call.resolve());
    }

    private void entregar(PluginCall call, AuthorizationResult r) {
        if (r.getAccessToken() == null || !r.getGrantedScopes().contains(LEER.getScopeUri())) call.reject("falta permiso", "PERMISO");
        else call.resolve(new JSObject().put("permiso", r.getAccessToken()));
    }

    private void fallar(PluginCall call, Exception e) {
        int codigo = e instanceof ApiException ? ((ApiException) e).getStatusCode() : CommonStatusCodes.ERROR;
        call.reject("fallo " + codigo, codigo == CommonStatusCodes.NETWORK_ERROR ? "RED" : codigo == CommonStatusCodes.CANCELED ? "CANCELADO" : "FALLO", e);
    }
}
