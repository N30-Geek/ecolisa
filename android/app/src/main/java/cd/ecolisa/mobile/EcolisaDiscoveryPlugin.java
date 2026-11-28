package cd.ecolisa.mobile;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@CapacitorPlugin(name = "EcolisaDiscovery")
public class EcolisaDiscoveryPlugin extends Plugin {

    private static final int DISCOVERY_UDP_PORT = 47822;
    private static final String DISCOVERY_MSG = "ECOLISA_DISCOVER";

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

            DatagramSocket socket = null;
            try {
                socket = new DatagramSocket();
                socket.setBroadcast(true);
                socket.setSoTimeout(1500);

                byte[] sendData = DISCOVERY_MSG.getBytes(StandardCharsets.UTF_8);
                for (InetAddress target : broadcastTargets) {
                    try {
                        DatagramPacket sendPacket = new DatagramPacket(sendData, sendData.length, target, DISCOVERY_UDP_PORT);
                        socket.send(sendPacket);
                    } catch (Exception ignored) {}
                }

                byte[] recvBuf = new byte[1024];
                DatagramPacket recvPacket = new DatagramPacket(recvBuf, recvBuf.length);
                socket.receive(recvPacket);

                String response = new String(recvPacket.getData(), 0, recvPacket.getLength(), StandardCharsets.UTF_8).trim();
                JSONObject json = new JSONObject(response);
                if ("ECOLISA".equals(json.optString("app"))) {
                    String ip = json.optString("ip", recvPacket.getAddress().getHostAddress());
                    int port = json.optInt("port", 47821);
                    result.put("found", true);
                    result.put("ip", ip);
                    result.put("port", port);
                    result.put("baseUrl", "http://" + ip + ":" + port);
                    result.put("domain", json.optString("domain", "ecolisa.local"));
                    result.put("schoolName", json.optString("schoolName", "Ecolisa"));
                    call.resolve(result);
                    return;
                }
            } catch (Exception ignored) {
                // Timeout ou UDP filtré : le client JS utilisera localIps pour scanner le sous-réseau exact
            } finally {
                if (socket != null) {
                    try { socket.close(); } catch (Exception ignored) {}
                }
            }

            result.put("found", false);
            call.resolve(result);
        }).start();
    }
}
