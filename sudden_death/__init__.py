"""
＿人人人人人人人＿
＞  鳩は唐揚げ  ＜
￣^Y^Y^Y^Y^Y^Y^Y￣
を作る
"""

import unicodedata

import click
import pyperclip


def text_len(text: str) -> int:
    """
    一行の長さを出す
    """
    count = 0
    for character in text:
        count += 2 if unicodedata.east_asian_width(character) in "FWA" else 1
    return count


def generator(msg: str) -> str:
    """
    ＿人人人人人人人＿
    ＞  鳩は唐揚げ  ＜
    ￣^Y^Y^Y^Y^Y^Y^Y￣
    を作る
    """
    messages = msg.split("\n")
    widths = [text_len(message) for message in messages]
    max_width = max(widths)
    # 上下の枠は全角幅で数え、左右の余白に1個ずつ足す。
    border_width = max_width // 2 + 2
    lines = ["＿" + "人" * border_width + "＿"]

    for message, width in zip(messages, widths, strict=True):
        padding = " " * ((max_width - width) // 2 + 2)
        lines.append(f"＞{padding}{message}{padding}＜")

    lines.append("￣" + "^Y" * border_width + "￣")
    return "\n".join(lines)


@click.command()
@click.argument("msg")
def cmd(msg: str = "") -> None:
    """
    コマンド
    """
    result = generator(msg)
    pyperclip.copy(result)
    click.echo(result)


def main() -> None:
    """
    メイン関数
    """
    cmd()


if __name__ == "__main__":
    main()
