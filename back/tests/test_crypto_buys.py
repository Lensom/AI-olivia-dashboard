"""Investing → Crypto: old rows read as buys, Binance CSV import and how it merges. Run: python -m unittest discover -s tests"""

import unittest

from app.investing.crypto import (
    CryptoTrade,
    holdings_from_trades,
    merge_imported,
    normalize_trade,
    parse_binance_orders,
    trades_from_doc,
)

BINANCE = """Time,OrderNo,Pair,Type¹,Side,Order Price,Order Amount,Time,Executed²,Average Price,Trading total³,Status
2026-12-04 20:49:57,11824550522,ETHUSDC,LIMIT,BUY,1547.2,0.0642ETH,2026-12-04 20:50:11,0.0642ETH,1547.2,99.33024USDC,Filled,
2025-11-28 21:54:52,7373296255,BTCUSDC,Limit,BUY,91183.21,0.00054BTC,2025-11-28 21:54:52,0.00054BTC,91176.44,49.2352776USDC,FILLED
2025-01-20 00:11:39,9600328903,SOLUSDT,Limit,BUY,245.1,0.69SOL,2025-01-20 00:11:40,0.69SOL,245.1,169.119USDT,FILLED
2025-01-21 10:00:00,1,SOLUSDT,Limit,SELL,250,0.1SOL,2025-01-21 10:00:00,0.1SOL,250,25USDT,FILLED
2025-01-22 10:00:00,2,ETHBTC,Limit,BUY,0.03,0.1ETH,2025-01-22 10:00:00,0.1ETH,0.03,0.003BTC,FILLED
2025-01-23 10:00:00,3,BTCUSDT,Limit,BUY,90000,0.001BTC,,0BTC,0,0USDT,CANCELED
"""


class OldRows(unittest.TestCase):
    def test_a_row_with_btc_and_eth_becomes_two_buys(self):
        trades = trades_from_doc({"purchase_rows": [
            {"id": "r1", "date": "03.01.2025", "btc_usd": "87,10", "btc_price": "96 785,45", "eth_usd": "", "eth_price": ""},
            {"id": "r2", "date": "10.02.2025", "btc_usd": "86,53", "btc_price": "97 232,04", "eth_usd": "37,38", "eth_price": "2670,33"},
        ]})
        self.assertEqual([(t.date, t.coin) for t in trades], [("2025-01-03", "BTC"), ("2025-02-10", "BTC"), ("2025-02-10", "ETH")])
        self.assertAlmostEqual(trades[0].price, 96785.45)
        self.assertAlmostEqual(trades[0].amount, 87.10 / 96785.45)

    def test_saved_buys_win_over_the_old_rows(self):
        doc = {"trades": [{"id": "a", "date": "2025-01-01", "coin": "sol", "usd": 10, "price": 200}],
               "purchase_rows": [{"id": "r", "date": "01.01.2025", "btc_usd": "5", "btc_price": "1"}]}
        self.assertEqual([(t.coin, t.amount) for t in trades_from_doc(doc)], [("SOL", 0.05)])


class Holdings(unittest.TestCase):
    def test_coins_held_are_the_sum_of_buys_biggest_spend_first(self):
        trades = [normalize_trade(CryptoTrade(coin=c, usd=u, price=p)) for c, u, p in
                  [("ETH", 10, 2000), ("BTC", 50, 100000), ("BTC", 50, 50000)]]
        held = holdings_from_trades(trades)
        self.assertEqual([h["symbol"] for h in held], ["BTC", "ETH"])
        self.assertEqual(held[0]["quantity"], "0.00150000")
        self.assertEqual(held[0]["name"], "Bitcoin")


class BinanceImport(unittest.TestCase):
    def test_only_filled_buys_for_dollars_are_read(self):
        trades, skipped = parse_binance_orders(BINANCE)
        self.assertEqual([(t.date, t.coin, t.amount, t.usd, t.ref) for t in trades], [
            ("2026-12-04", "ETH", 0.0642, 99.33024, "11824550522"),
            ("2025-11-28", "BTC", 0.00054, 49.2352776, "7373296255"),
            ("2025-01-20", "SOL", 0.69, 169.119, "9600328903"),
        ])
        self.assertEqual(skipped, 3)

    def test_another_file_is_refused(self):
        with self.assertRaises(ValueError):
            parse_binance_orders("Date,Amount\n2025-01-01,5\n")

    def test_a_hand_typed_buy_is_replaced_by_the_exact_order(self):
        typed = normalize_trade(CryptoTrade(id="mine", date="28.11.2025", coin="BTC", usd=50, price=91176.44))
        merged, counts = merge_imported([typed], parse_binance_orders(BINANCE)[0])
        btc = [t for t in merged if t.coin == "BTC"]
        self.assertEqual(len(btc), 1)
        self.assertEqual((btc[0].id, btc[0].usd, btc[0].ref), ("mine", 49.2352776, "7373296255"))
        self.assertEqual(counts, {"added": 2, "updated": 1, "already": 0})

    def test_importing_the_same_file_twice_adds_nothing(self):
        once, _ = merge_imported([], parse_binance_orders(BINANCE)[0])
        twice, counts = merge_imported(once, parse_binance_orders(BINANCE)[0])
        self.assertEqual(len(twice), len(once))
        self.assertEqual(counts, {"added": 0, "updated": 0, "already": 3})

    def test_a_different_buy_the_same_day_is_kept(self):
        typed = normalize_trade(CryptoTrade(date="2025-11-28", coin="BTC", usd=500, price=91000))
        merged, counts = merge_imported([typed], parse_binance_orders(BINANCE)[0])
        self.assertEqual(len([t for t in merged if t.coin == "BTC"]), 2)
        self.assertEqual(counts["updated"], 0)


if __name__ == "__main__":
    unittest.main()
