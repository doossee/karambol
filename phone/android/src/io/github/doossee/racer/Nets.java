package io.github.doossee.racer;

import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.nio.channels.SelectionKey;
import java.nio.channels.Selector;
import java.nio.channels.SocketChannel;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

// Looks for computers with the game in the networks around the phone: which addresses take a connection at a port of the game. Whether it really
// is the game the page asks itself, see client/where.js.
final class Nets {
  // A second copy of the program on the same computer takes the next port, the last one is 7787.
  private static final int FIRST = 7777, USUAL = 7779, LAST = 7787, MANY = 128, PATIENCE = 500;

  private Nets() { }

  // Addresses such as http://192.168.1.5:7777/, those next to the own one first: a router gives them in a row. Takes about three seconds.
  static List<String> near() {
    Set<InetSocketAddress> doors = new LinkedHashSet<>();
    List<InetSocketAddress> in = new ArrayList<>();
    try {
      List<byte[]> nets = own();
      for (int port = FIRST; port <= USUAL; port++)
        for (byte[] me : nets)
          for (int away = 1; away < 254; away++)
            for (int host : new int[] { (me[3] & 255) - away, (me[3] & 255) + away })
              if (host > 0 && host < 255)
                doors.add(new InetSocketAddress(InetAddress.getByAddress(new byte[] { me[0], me[1], me[2], (byte) host }), port));
      in.addAll(open(new ArrayList<>(doors)));
      // Where one copy runs there may be more.
      doors.clear();
      for (InetAddress pc : in.stream().map(InetSocketAddress::getAddress).distinct().toArray(InetAddress[]::new))
        for (int port = USUAL + 1; port <= LAST; port++)
          doors.add(new InetSocketAddress(pc, port));
      in.addAll(open(new ArrayList<>(doors)));
    } catch (IOException | RuntimeException e) {
      // No network at all: then there is no computer either. Android 11 and 12 may say it with a NullPointerException.
    }
    List<String> out = new ArrayList<>();
    for (InetSocketAddress door : in)
      out.add("http://" + door.getAddress().getHostAddress() + ":" + door.getPort() + "/");
    return out;
  }

  // The own addresses of the phone in networks at home; those of the telephone company, where nobody hears a call to all, and of a VPN lead
  // nowhere near.
  private static List<byte[]> own() throws IOException {
    List<byte[]> out = new ArrayList<>();
    for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces()))
      try {
        if (n.isUp() && !n.isLoopback() && !n.isPointToPoint() && n.supportsMulticast() && !n.getName().matches("(rmnet|ccmni|seth|sipa|wwan).*"))
          for (InterfaceAddress a : n.getInterfaceAddresses())
            if (a.getAddress() instanceof Inet4Address && a.getAddress().isSiteLocalAddress())
              out.add(a.getAddress().getAddress());
      } catch (IOException e) {
        // This one has gone a moment ago; the others are still there.
      }
    return out;
  }

  // Those of the doors that open, in the same order.
  private static List<InetSocketAddress> open(List<InetSocketAddress> doors) throws IOException {
    List<InetSocketAddress> in = new ArrayList<>();
    for (int i = 0; i < doors.size(); i += MANY)
      knock(doors.subList(i, Math.min(i + MANY, doors.size())), in);
    List<InetSocketAddress> out = new ArrayList<>(doors);
    out.retainAll(in);
    return out;
  }

  // Knocks at all these doors at once.
  private static void knock(List<InetSocketAddress> doors, List<InetSocketAddress> in) throws IOException {
    int silent = 0;
    try (Selector all = Selector.open()) {
      for (InetSocketAddress door : doors) {
        SocketChannel c = SocketChannel.open();
        c.configureBlocking(false);
        try {
          c.connect(door);
          c.register(all, SelectionKey.OP_CONNECT, door);
          silent++;
        } catch (IOException e) {
          c.close();
        }
      }
      long end = System.nanoTime() + PATIENCE * 1_000_000L;
      for (long left = PATIENCE; left > 0 && silent > 0; left = (end - System.nanoTime()) / 1_000_000L) {
        all.select(left);
        silent -= all.selectedKeys().size();
        for (SelectionKey k : all.selectedKeys()) {
          try (SocketChannel c = (SocketChannel) k.channel()) {
            if (c.finishConnect())
              in.add((InetSocketAddress) k.attachment());
          } catch (IOException e) {
            // Nobody opens there.
          }
        }
        all.selectedKeys().clear();
      }
      for (SelectionKey k : all.keys())
        k.channel().close();
    }
  }
}
