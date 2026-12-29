package io.github.imateom.misgastos;

import android.content.res.Configuration;
import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    // El color de la cabecera en src/tema.ts.
    private static final int CLARO = 0xFF7A1F4B, OSCURO = 0xFF5A1A3B;

    /** Pinta de vino la franja del reloj, como la cabecera de la app, para que siempre se lea. */
    private void pintarFranja() {
        View todo = getWindow().getDecorView();
        ColorDrawable franja = new ColorDrawable();
        todo.getOverlay().add(franja);
        todo.addOnLayoutChangeListener((v, a, b, c, d, e, f, g, h) -> {
            WindowInsetsCompat i = ViewCompat.getRootWindowInsets(v);
            boolean oscuro = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
            franja.setColor(oscuro ? OSCURO : CLARO);
            franja.setBounds(0, 0, v.getWidth(), i == null ? 0 : i.getInsets(WindowInsetsCompat.Type.statusBars()).top);
        });
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(Huella.class);
        registerPlugin(Google.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        pintarFranja();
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
