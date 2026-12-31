import Foundation

// Looks for computers with the game in the networks around the phone: which addresses take a connection at a port of the game. Whether it really
// is the game the page asks itself, see client/where.js.
enum Nets {
  // A second copy of the program on the same computer takes the next port, the last one is 7787.
  private static let usual: [UInt16] = [7777, 7778, 7779], more: ClosedRange<UInt16> = 7780...7787
  private static let many = 128, patience = 0.5
  private struct Door { let host: UInt32, port: UInt16 }

  // Addresses such as http://192.168.1.5:7777/, those next to the own one first: a router gives them in a row. Takes about three seconds.
  static func near() -> [String] {
    let nets = own()
    var doors: [Door] = []
    for port in usual {
      for me in nets {
        let away = { (h: UInt32) in h > me ? h - me : me - h }
        let hosts = (1...254).map { me & 0xffff_ff00 | UInt32($0) }.filter { $0 != me }
        doors += hosts.sorted { away($0) < away($1) }.map { Door(host: $0, port: port) }
      }
    }
    let first = open(doors)
    // Where one copy runs there may be more.
    var seen: Set<UInt32> = []
    let next = open(first.map(\.host).filter { seen.insert($0).inserted }.flatMap { host in more.map { Door(host: host, port: $0) } })
    return (first + next).map { "http://\($0.host >> 24).\($0.host >> 16 & 255).\($0.host >> 8 & 255).\($0.host & 255):\($0.port)/" }
  }

  // The own addresses of the phone. en: Wi-Fi and a cable. bridge: the phone itself is the access point.
  private static func own() -> [UInt32] {
    var first: UnsafeMutablePointer<ifaddrs>?, out: [UInt32] = []
    guard getifaddrs(&first) == 0 else { return [] }
    defer { freeifaddrs(first) }
    for i in sequence(first: first, next: { $0?.pointee.ifa_next }) {
      guard let q = i?.pointee, let a = q.ifa_addr, a.pointee.sa_family == UInt8(AF_INET), let name = q.ifa_name.map({ String(cString: $0) }), name.hasPrefix("en") || name.hasPrefix("bridge") else { continue }
      let ip = a.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { UInt32(bigEndian: $0.pointee.sin_addr.s_addr) }
      // 169.254: a network that has given no address.
      if ip >> 16 != 0xa9fe, !out.contains(ip) { out.append(ip) }
    }
    return out
  }

  // Those of the doors that open, in the same order.
  private static func open(_ doors: [Door]) -> [Door] {
    stride(from: 0, to: doors.count, by: many).flatMap { knock(Array(doors[$0..<min($0 + many, doors.count)])) }
  }

  // Knocks at all these doors at once.
  private static func knock(_ doors: [Door]) -> [Door] {
    var knocks: [pollfd] = doors.map { door in
      let s = socket(AF_INET, SOCK_STREAM, 0)
      guard s >= 0 else { return pollfd(fd: -1, events: 0, revents: 0) }
      _ = fcntl(s, F_SETFL, O_NONBLOCK)
      var a = sockaddr_in()
      a.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
      a.sin_family = sa_family_t(AF_INET)
      a.sin_port = door.port.bigEndian
      a.sin_addr.s_addr = door.host.bigEndian
      let r = withUnsafePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(s, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) } }
      if r != 0 && errno != EINPROGRESS {
        close(s)
        return pollfd(fd: -1, events: 0, revents: 0)
      }
      return pollfd(fd: s, events: Int16(POLLOUT), revents: 0)
    }
    var out: [Int] = []
    let end = Date().addingTimeInterval(patience)
    while knocks.contains(where: { $0.fd >= 0 }), end.timeIntervalSinceNow > 0 {
      guard poll(&knocks, nfds_t(knocks.count), Int32(end.timeIntervalSinceNow * 1000) + 1) > 0 else { break }
      for i in knocks.indices where knocks[i].fd >= 0 && knocks[i].revents != 0 {
        var e: Int32 = 0, n = socklen_t(MemoryLayout<Int32>.size)
        if getsockopt(knocks[i].fd, SOL_SOCKET, SO_ERROR, &e, &n) == 0, e == 0 { out.append(i) }
        close(knocks[i].fd)
        knocks[i].fd = -1
      }
    }
    for k in knocks where k.fd >= 0 { close(k.fd) }
    return out.sorted().map { doors[$0] }
  }
}
