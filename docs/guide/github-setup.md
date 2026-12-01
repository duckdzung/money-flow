# GitHub setup (maintainer checklist)

1. Run `bash scripts/bootstrap.sh` to install the locked dependencies for the included mobile source. Never commit `.env`, device data, signing files or tokens.
2. Create an empty private repository if desired; push the initial branch. Change `com.example.flow` to a unique application ID before signing or distribution.
3. Set `main` as default branch. Configure a ruleset: require PRs, status check `verify`, resolved conversations, no force pushes or deletions, and approval when another maintainer is available. Select the exact status name after the first successful Actions run.
4. Set a tag ruleset for `v*`; only maintainers should create release tags. Configure a `release` environment with required reviewers if the GitHub plan and visibility support it. Do not substitute this documentation for configured protection.
5. Check that Actions permissions default to read-only. Enable `EXPO_TOKEN` only if optional EAS builds are desired, then set up the Expo project and native signing. Never put this token into client code.
6. Run the manual native-check workflow on both platforms; resolve any SDK, simulator, Xcode scheme or Gradle incompatibility. E2E is not a required status until real flows exist and are green.
7. Draft releases are created by CI on version tags; mobile signing and store publishing are separately approved. Verify release artifacts on devices before publishing.

The installed app has no network dependency. GitHub and EAS are development infrastructure, not application services.
