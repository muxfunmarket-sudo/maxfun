package uz.maxfun.market;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(MaxfunDevicePlugin.class);
        super.onCreate(state);
    }
}
