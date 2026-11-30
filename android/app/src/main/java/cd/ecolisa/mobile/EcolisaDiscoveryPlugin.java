package cd.ecolisa.mobile;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;
import androidx.core.app.NotificationCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

@CapacitorPlugin(
    name = "EcolisaDiscovery",
    permissions = {
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA })
    }
)
public class EcolisaDiscoveryPlugin extends Plugin {

    private static final int LAN_HTTP_PORT = 47821;
    private static final int DISCOVERY_UDP_PORT = 47822;
    private static final String DISCOVERY_MSG = "ECOLISA_DISCOVER";

    @PluginMethod
    public void ensureCameraPermission(PluginCall call) {
        if (getPermissionState("camera") == PermissionState.GRANTED) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        requestPermissionForAlias("camera", call, "cameraPermissionCallback");
    }

    @PermissionCallback
    private void cameraPermissionCallback(PluginCall call) {
        JSObject res = new JSObject();
        res.put("granted", getPermissionState("camera") == PermissionState.GRANTED);
        call.resolve(res);
    }

    @PluginMethod
    public void sendLocalNotification(PluginCall call) {
        String title = call.getString("title", "Ecolisa Mobile");
        String body = call.getString("body", "");
        int notifId = call.getInt("id", (int) (System.currentTimeMillis() % 100000));
        String channelId = "ecolisa_schedule_alerts";

        try {
            Context ctx = getContext();
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) {
                call.resolve();
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(
                    channelId,
                    "Rappels d'horaires & alertes Ecolisa",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Alertes 15 minutes avant les cours et notifications pédagogiques");
                channel.enableVibration(true);
                nm.createNotificationChannel(channel);
            }
            int iconRes = ctx.getApplicationInfo().icon;
            NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, channelId)
                .setSmallIcon(iconRes != 0 ? iconRes : android.R.drawable.ic_dialog_info)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true);

            nm.notify(notifId, builder.build());
        } catch (Exception ignored) {}

        JSObject res = new JSObject();
        res.put("sent", true);
        call.resolve(res);
    }

    @PluginMethod
    public void discover(PluginCall call) {
        new Thread(() -> {
            JSObject result = new JSObject();
            List<String> localIps = new ArrayList<>();
            Set<InetAddress> broadcastTargets = new HashSet<>();

            try {
                broadcastTargets.add(InetAddress.getByName("255.255.255.255"));
            } catch (Exception ignored) {}

            try {
                Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
                while (ifaces != null && ifaces.hasMoreElements()) {
                    NetworkInterface iface = ifaces.nextElement();
                    if (!iface.isUp() || iface.isLoopback()) continue;
                    for (InterfaceAddress ifAddr : iface.getInterfaceAddresses()) {
                        InetAddress addr = ifAddr.getAddress();
                        if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                            String hostIp = addr.getHostAddress();
                            if (hostIp != null && !hostIp.startsWith("127.")) {
                                localIps.add(hostIp);
                            }
                            InetAddress bcast = ifAddr.getBroadcast();
                            if (bcast != null) {
                                broadcastTargets.add(bcast);
                            }
                        }
                    }
                }
            } catch (Exception ignored) {}

            JSArray ipArray = new JSArray();
            for (String ip : localIps) {
                ipArray.put(ip);
            }
            result.put("localIps", ipArray);

            // 1. Découverte UDP ultra-rapide (double envoi, timeout 650ms)
            DatagramSocket socket = null;
            try {
                socket = new DatagramSocket();
                socket.setBroadcast(true);
                socket.setSoTimeout(650);

                byte[] sendData = DISCOVERY_MSG.getBytes(StandardCharsets.UTF_8);
                for (InetAddress target : broadcastTargets) {
                    try {
                        socket.send(new DatagramPacket(sendData, sendData.length, target, DISCOVERY_UDP_PORT));
                    } catch (Exception ignored) {}
                }

                byte[] recvBuf = new byte[1024];
                DatagramPacket recvPacket = new DatagramPacket(recvBuf, recvBuf.length);
                socket.receive(recvPacket);

                String response = new String(recvPacket.getData(), 0, recvPacket.getLength(), StandardCharsets.UTF_8).trim();
                JSONObject json = new JSONObject(response);
                if ("ECOLISA".equals(json.optString("app"))) {
                    String ip = json.optString("ip", recvPacket.getAddress().getHostAddress());
                    int port = json.optInt("port", LAN_HTTP_PORT);
                    result.put("found", true);
                    result.put("ip", ip);
                    result.put("port", port);
                    result.put("baseUrl", "http://" + ip + ":" + port);
                    result.put("schoolName", json.optString("schoolName", "Ecolisa"));
                    call.resolve(result);
                    return;
                }
            } catch (Exception ignored) {
                // Basculer immédiatement sur le scan TCP natif ultra-rapide
            } finally {
                if (socket != null) {
                    try { socket.close(); } catch (Exception ignored) {}
                }
            }

            // 2. Scan TCP natif multi-thread du sous-réseau /24 (port 47821, < 700ms)
            Set<String> prefixes = new HashSet<>();
            for (String ip : localIps) {
                String[] parts = ip.split("\\.");
                if (parts.length == 4) {
                    prefixes.add(parts[0] + "." + parts[1] + "." + parts[2]);
                }
            }

            for (String prefix : prefixes) {
                JSONObject hit = scanSubnetNativeTcp(prefix);
                if (hit != null) {
                    String ip = hit.optString("ip", "");
                    int port = hit.optInt("port", LAN_HTTP_PORT);
                    result.put("found", true);
                    result.put("ip", ip);
                    result.put("port", port);
                    result.put("baseUrl", "http://" + ip + ":" + port);
                    result.put("schoolName", hit.optString("schoolName", "Ecolisa"));
                    call.resolve(result);
                    return;
                }
            }

            result.put("found", false);
            call.resolve(result);
        }).start();
    }

    private JSONObject scanSubnetNativeTcp(String prefix) {
        AtomicReference<JSONObject> found = new AtomicReference<>(null);
        ExecutorService pool = Executors.newFixedThreadPool(36);
        try {
            for (int i = 1; i <= 254; i++) {
                final String candidateIp = prefix + "." + i;
                pool.execute(() -> {
                    if (found.get() != null) return;
                    try (Socket s = new Socket()) {
                        s.connect(new InetSocketAddress(candidateIp, LAN_HTTP_PORT), 180);
                    } catch (Exception e) {
                        return;
                    }
                    if (found.get() != null) return;
                    JSONObject verified = verifyEcolisaHttp(candidateIp, LAN_HTTP_PORT);
                    if (verified != null) {
                        found.compareAndSet(null, verified);
                    }
                });
            }
            pool.shutdown();
            pool.awaitTermination(1800, TimeUnit.MILLISECONDS);
        } catch (Exception ignored) {
        } finally {
            pool.shutdownNow();
        }
        return found.get();
    }

    private JSONObject verifyEcolisaHttp(String ip, int port) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL("http://" + ip + ":" + port + "/api/lan/discover");
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(450);
            conn.setReadTimeout(450);
            conn.setRequestMethod("GET");
            if (conn.getResponseCode() != 200) return null;
            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) sb.append(line);
            reader.close();
            JSONObject json = new JSONObject(sb.toString());
            if (json.optBoolean("ok") && "ECOLISA".equals(json.optString("app"))) {
                json.put("ip", ip);
                json.put("port", port);
                return json;
            }
        } catch (Exception ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
        return null;
    }
}
