# hato-botから共通CIを同期する

[同期ワークフロー](../../.github/workflows/pr-copy-ci-sudden-death.yml)はhato-botの`develop`から共通のワークフローとスクリプト、`.github/ci-sync.json`に指定した設定を取り込みます。先にhato-botでこの設定を公開してください。

- 共有する設定はhato-botで変更します。[検証処理](../validate_ci_sync.mjs)も同期対象です。
- sudden-death固有のワークフローは`*sudden-death.yml`、専用スクリプトはパスに`sudden_death`を含めます。共有部分から削除されたワークフローやスクリプトは同期先からも削除されます。
- `go.mod`と`go.sum`を一緒に取り込み、モジュール名を`github.com/dev-hato/sudden-death`にします。Pythonの依存とnpmのスクリプトは同期先で管理します。
- `actions.lock`はコピー後にGitHubの公式CLIで生成します。CodeQLを使う場合は、リポジトリの設定でAdvanced setupとDefault setupが競合していないことを確認してください。

## 動作確認

リポジトリのルートでNode.jsと[mikefarah/yq](https://github.com/mikefarah/yq)を使い、`node --test`を実行します。
テストは一時ディレクトリで[同期処理](pr_copy_ci/copy_ci.mjs)を実行し、入力不備での停止、固有ファイルの保持、再実行後の差分を確認します。
