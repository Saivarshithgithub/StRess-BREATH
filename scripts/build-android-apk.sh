#!/usr/bin/env bash
# Builds the debug APK for Reset Breathing.
#
#   npm run android:apk
#   npm run android:apk -- --skip-sync        (reuse the already-synced web bundle)
#
# Prefers the project-local toolchain when present:
#   .cache/android/jdk    Temurin JDK 21
#   .cache/android/sdk    Android SDK Platform 36 + Build-Tools 36.0.0
# Otherwise falls back to JAVA_HOME/java and ANDROID_HOME/ANDROID_SDK_ROOT
# from the environment (for example Android Studio's JDK and SDK).
#
# Gradle caches and the debug keystore stay inside the project:
#   GRADLE_USER_HOME=./.cache/gradle
#   ANDROID_USER_HOME=./.cache/android-user
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOCAL="$ROOT/.cache/android"

skip_sync=0
gradle_args=()
for arg in "$@"; do
  case "$arg" in
    --skip-sync) skip_sync=1 ;;
    *) gradle_args+=("$arg") ;;
  esac
done

# --- JDK 21: project-local first, then JAVA_HOME / PATH -----------------------
if [[ -x "$LOCAL/jdk/bin/java" ]]; then
  export JAVA_HOME="$LOCAL/jdk"
elif [[ -z "${JAVA_HOME:-}" || ! -x "${JAVA_HOME}/bin/java" ]]; then
  if ! command -v java >/dev/null 2>&1; then
    echo "No JDK found. Install JDK 21 or set JAVA_HOME, or see README.md → Android app and APK." >&2
    exit 1
  fi
fi
if [[ -n "${JAVA_HOME:-}" ]]; then
  export PATH="$JAVA_HOME/bin:$PATH"
fi

# --- Android SDK Platform 36: project-local first, then ANDROID_HOME ---------
if [[ -d "$LOCAL/sdk/platforms/android-36" ]]; then
  export ANDROID_HOME="$LOCAL/sdk"
  export ANDROID_SDK_ROOT="$LOCAL/sdk"
elif [[ -z "${ANDROID_HOME:-}" && -n "${ANDROID_SDK_ROOT:-}" ]]; then
  export ANDROID_HOME="$ANDROID_SDK_ROOT"
fi

if [[ -z "${ANDROID_HOME:-}" || ! -d "${ANDROID_HOME}/platforms/android-36" ]]; then
  echo "Android SDK Platform 36 not found." >&2
  echo "Expected $LOCAL/sdk/platforms/android-36, or ANDROID_HOME pointing at an SDK with platforms/android-36." >&2
  echo "See README.md → Android app and APK." >&2
  exit 1
fi
export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-$ANDROID_HOME}"

# --- Keep every Gradle / Android cache inside the project --------------------
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$ROOT/.cache/gradle}"
export ANDROID_USER_HOME="${ANDROID_USER_HOME:-$ROOT/.cache/android-user}"
mkdir -p "$GRADLE_USER_HOME" "$ANDROID_USER_HOME"

echo "JAVA_HOME=$JAVA_HOME"
echo "ANDROID_HOME=$ANDROID_HOME"
echo "GRADLE_USER_HOME=$GRADLE_USER_HOME"

cd "$ROOT"
if [[ "$skip_sync" -eq 0 ]]; then
  npm run android:sync
fi

cd "$ROOT/android"
./gradlew assembleDebug --no-daemon --console=plain ${gradle_args[@]+"${gradle_args[@]}"}

APK="$ROOT/android/app/build/outputs/apk/debug/app-debug.apk"
if [[ -f "$APK" ]]; then
  echo
  echo "APK ready: $APK ($(du -h "$APK" | cut -f1))"
fi
