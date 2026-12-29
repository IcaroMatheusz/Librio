#!/usr/bin/env bash
# Generates the Android project and builds the release APK on the CI runner.
# Expects the LIBRIO_UPLOAD_* signing variables; see plugins/withAndroidReleaseSigning.js.
set -euo pipefail
cd "$(dirname "$0")/.."

# Phones only. x86 and x86_64 serve emulators and doubled the native build.
architectures="armeabi-v7a,arm64-v8a"

# Reuses C++ objects from earlier builds. The compiler is compared by content
# because its timestamps differ between runners, and the libraries that use
# precompiled headers need the sloppiness options to be cached at all.
export CCACHE_COMPILERCHECK=content
export CCACHE_SLOPPINESS=pch_defines,time_macros,include_file_mtime,include_file_ctime
export CCACHE_MAXSIZE=1G
if command -v ccache >/dev/null; then
  export CMAKE_C_COMPILER_LAUNCHER=ccache
  export CMAKE_CXX_COMPILER_LAUNCHER=ccache
  ccache --zero-stats
fi

npx expo prebuild --platform android --no-install

cd android
chmod +x gradlew
# Release embeds the Metro bundle in the APK. Debug APKs expect a
# running Metro server and fail on a standalone phone install.
# The :app: prefix matters: without it, Gradle also packages every library as
# a separate AAR that nobody uses.
./gradlew :app:assembleRelease \
  --build-cache \
  "-PreactNativeArchitectures=$architectures" \
  "-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g"

if command -v ccache >/dev/null; then ccache --show-stats; fi

# A phone without its own libraries installs the APK and crashes on launch.
found="$(unzip -Z1 app/build/outputs/apk/release/app-release.apk | sed -n 's|^lib/\([^/]*\)/.*|\1|p' | sort -u | paste -sd, -)"
if [ "$found" != "arm64-v8a,armeabi-v7a" ]; then
  echo "Arquiteturas inesperadas no APK: $found"
  exit 1
fi
