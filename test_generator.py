"""吹き出しの枠と文字の配置を確認する。"""

import unittest

from sudden_death import generator


class GeneratorTest(unittest.TestCase):
    """入力の改行と表示幅を保つ。"""

    def test_empty(self):
        """空文字列でも本文の行を1つ残す。"""
        self.assertEqual(generator(""), "＿人人＿\n＞    ＜\n￣^Y^Y￣")

    def test_multiline(self):
        """半角と全角が混在する場合は最長行に合わせる。"""
        self.assertEqual(
            generator("ab\nあいう"),
            "＿人人人人人＿\n＞    ab    ＜\n＞  あいう  ＜\n￣^Y^Y^Y^Y^Y￣",
        )

    def test_trailing_newline(self):
        """末尾の改行も空行として扱う。"""
        self.assertEqual(
            generator("猫\n"), "＿人人人＿\n＞  猫  ＜\n＞      ＜\n￣^Y^Y^Y￣"
        )

    def test_odd_width(self):
        """奇数幅の余りは左右どちらにも足さない。"""
        self.assertEqual(
            generator("☆\nabc"), "＿人人人＿\n＞  ☆  ＜\n＞  abc  ＜\n￣^Y^Y^Y￣"
        )
