# Changelog

## [Unreleased]

## [0.6.0]

### Added

- `phrases`: a short message, such as `skip`, that stands for a fixed line the model gets next to it, for the people you name. It can have a button in the Web composer that only they see, and a log of when it was used and on which answer.

## [0.5.0]

### Changed

- Runs on DSH 0.4 as well: `engines.dsh` now ends below 0.5 (it was `<0.4.0-0`). Checked on DSH 0.4.0-rc.1; 0.3 keeps working.

## [0.4.2]

### Changed

- Runs on DSH 0.3 as well: `engines.dsh` is now `>=0.2.2-rc.1 <0.4.0-0` (it was `<0.3.0-0`, which made DSH 0.3 refuse the plugin). Checked on DSH 0.3.0-rc.1; nothing else changed, and 0.2.2 keeps working.

## [0.4.1]

### Changed

- The sender line for another agent session reads `the agent in session <id>` instead of naming the harness, so the notice reads the same on any harness.

## [0.4.0]

### Added

- A person's message that reaches a step with no text and no attachments gets a notice with an error line, even without metadata: a lost body used to show as the sender line alone, which a model reads as an empty message and works around.

## [0.3.0]

### Added

- Messages are described whatever their source kind, so a send a channel mirrors into a session under its own kind (Telegram's `telegram-post`) gets its line too; only this plugin's notices are skipped.
- A sender that is not a person can carry `chat` on its principal, naming where it posted the message: `[Message from scheduled job "Check-in", posted to Telegram "Notify"]`.

## [0.2.0]

### Added

- Web UI: a message whose `source.principal` is an agent (`dsh-session`, `cron-job`, `external`) is drawn on the assistant's side with a line naming its sender, instead of as the owner's bubble. Covers `open_session`/`prompt_session` messages, scheduled job prompts and sends channel plugins mirror into sessions, keyed on the principal only.

## [0.1.0]

### Added

- First release: a context notice before each user message that carries `source.principal` or `source.envelope`, with sender, channel, chat, send time, reply and forward. Settings for each part, the time zone, the quote length and the channels to cover.
