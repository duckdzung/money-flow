# GitHub setup (maintainer checklist)

1. Run `bash scripts/bootstrap.sh` to install the locked dependencies for the included mobile source. Never commit `.env`, device data, signing files or tokens.
2. Create an empty private repository if desired; push the initial branch. Change `com.example.flow` to a unique application ID before signing or distribution.
3. Set `main` as the default branch. CI verifies pull requests, pushes to `main`, and pushes of `v*` tags. If the GitHub plan and visibility support branch rules, require PRs, the `verify` status check, resolved conversations, and approval when another maintainer is available. Block force pushes and branch deletion.
4. Restrict creation of `v*` tags to maintainers with a tag ruleset when available. Configure required reviewers for the `release` environment if supported. Apply these controls in GitHub repository settings.
5. Check that Actions permissions default to read-only. Enable `EXPO_TOKEN` only if optional EAS builds are desired, then set up the Expo project and native signing. Never put this token into client code.
6. Run the manual native-check workflow on both platforms; resolve any SDK, simulator, Xcode scheme or Gradle incompatibility. E2E is not a required status until real flows exist and are green.
7. Follow the [release guide](../../RELEASING.md) to push an annotated tag. CI builds both platforms and attaches the files to a draft. Verify the artifacts on the appropriate devices or simulator before publishing.

The installed app has no network dependency. GitHub and EAS are development infrastructure, not application services.
