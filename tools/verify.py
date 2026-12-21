#!/usr/bin/env python3
"""统一验证入口：python3 tools/verify.py [--fast|--changed|--full] [--profile ...] ...

用法示例：
    bash tools/verify.sh --changed            # 按改动路径选受影响项（默认）
    bash tools/verify.sh --fast               # 语法 + 四套领域 node + selfcheck（pre-commit）
    bash tools/verify.sh --full --profile ci  # 全量（CI）
    python3 tools/verify.py --list
    python3 tools/verify.py --explain
    python3 tools/verify.py --self-test
    python3 tools/verify.py --update-baselines --area difficulty --reason "..."
    python3 tools/verify.py --pre-push-check
退出码：0 通过；1 项失败；2 环境错误；3 门禁问题。
"""
import sys
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from verify.runner import main  # noqa: E402

if __name__ == "__main__":
    sys.exit(main())
