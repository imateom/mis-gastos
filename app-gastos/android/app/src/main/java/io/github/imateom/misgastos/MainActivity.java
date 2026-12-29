package io.github.imateom.misgastos;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(Huella.class);
        registerPlugin(Google.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Atrás vuelve a Inicio, como en la web; desde Inicio deja la app sin cerrarla.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = getBridge().getWebView();
                if (web.canGoBack()) web.goBack();
                else moveTaskToBack(true);
            }
        });
    }
}
