"""A dead database connection fails a request in seconds on Windows, not after a minute, and a request after a quiet
spell gets fresh connections instead of ones that died meanwhile.

Run: python -m unittest discover -s tests
"""

import socket
import sys
import unittest
from types import SimpleNamespace

from app.db import _TCP_MAXRT, DEAD_SOCKET_SECONDS, IdleDrain, cap_retransmissions


class CapRetransmissionsTest(unittest.TestCase):
    @unittest.skipUnless(sys.platform == "win32", "the cap is a Windows socket option")
    def test_a_connection_socket_gives_up_retransmitting_after_a_few_seconds(self):
        a, b = socket.socketpair()
        try:
            cap_retransmissions(SimpleNamespace(pgconn=SimpleNamespace(socket=a.fileno())))
            self.assertEqual(a.getsockopt(socket.IPPROTO_TCP, _TCP_MAXRT), DEAD_SOCKET_SECONDS)
            # The socket still belongs to its owner: capping it must not close it.
            a.sendall(b"x")
            self.assertEqual(b.recv(1), b"x")
        finally:
            a.close()
            b.close()

    @unittest.skipIf(sys.platform == "win32", "elsewhere tcp_user_timeout does this")
    def test_other_systems_leave_the_socket_alone(self):
        cap_retransmissions(SimpleNamespace(pgconn=SimpleNamespace(socket=-1)))


class IdleDrainTest(unittest.TestCase):
    def setUp(self):
        self.now = 1000.0
        self.drain = IdleDrain(idle_seconds=60, clock=lambda: self.now)

    def test_requests_close_together_keep_the_connections(self):
        for _ in range(5):
            self.now += 30
            self.assertFalse(self.drain.touch())

    def test_the_first_request_after_a_quiet_spell_replaces_them_once(self):
        self.now += 61
        self.assertTrue(self.drain.touch())
        # The page's other requests, sent at the same moment, use the fresh connections.
        self.assertFalse(self.drain.touch())


if __name__ == "__main__":
    unittest.main()
