package perso.oeniscan;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Lecture du texte des photos par ML Kit (voir OeniscanOcrPlugin.java)
        registerPlugin(OeniscanOcrPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
