# Bliss Kit agent protocol

## Shared Bliss quota governor

- Work in this repository participates in the shared Bliss daily agent budget.
- Automatic pulse/sweep heartbeats are limited to Monday-Friday 09:00-16:15 ET.
- Off-hours wake checks are at most once per local hour and must not spend agent units unless an operator manually starts work.
- Each agent cycle updates the shared runtime budget file; stop nonessential work when usage reaches 70% of the daily cap.
- Never raise the daily cap or bypass the market-hours window without an explicit operator mailbox directive.

## Distribution boundary

- The kit is a clean-room operator template: no secrets, proprietary data, wwv assets, or live broker connections belong here.
- Generated samples must remain paper/research-only and reproducible on a fresh machine.
