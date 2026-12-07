# LiteRT-LM's native code calls its Kotlin classes by name over JNI (e.g. the internal
# callback's onMessage/onDone). The AAR ships no keep rules, so R8 renames them and the app
# aborts with NoSuchMethodError on the first answer. Keep the whole API as-is.
-keep class com.google.ai.edge.litertlm.** { *; }
-keepclassmembers class com.google.ai.edge.litertlm.** { *; }

# sherpa-onnx native code builds these config/result classes through JNI.
-keep class com.k2fsa.sherpa.onnx.** { *; }

# Photo OCR's JNI bridge (src/main/cpp/ort_shim.cpp) binds these by name.
-keep class dev.sidekick.engine.OrtShim { *; }

# sherpa-onnx's TTS calls the chunk callback's invoke([F)Ljava/lang/Integer; over JNI.
-keep class dev.sidekick.engine.TtsChunks { *; }

# The picture library (src/main/cpp/sd_jni.cpp) calls the progress callback's onProgress by name.
# Renamed by R8, every picture failed with NoSuchMethodError on the phone (release build).
-keep interface dev.sidekick.engine.ImageGen$Progress { *; }

# IdleFrames.kt reads and swaps these React Native fields by name (no frames while nothing changes).
# Renamed by R8 it would find none and leave React Native's per-frame callbacks as they are.
-keepclassmembers class com.facebook.react.fabric.FabricUIManager {
  private *** mMountItemDispatcher;
  private boolean mDriveCxxAnimations;
}
-keepclassmembers class com.facebook.react.fabric.mounting.MountItemDispatcher {
  private java.util.Queue viewCommandMountItems;
  private java.util.Queue mountItems;
  private java.util.Queue preMountItems;
}
-keepclassmembers class com.facebook.react.animated.NativeAnimatedModule {
  private *** operations;
  private *** preOperations;
}
-keepclassmembers class com.facebook.react.animated.NativeAnimatedModule$ConcurrentOperationQueue {
  private java.util.Queue queue;
  private *** peekedOperation;
}
-keepclassmembers class com.facebook.react.runtime.ReactHostImpl {
  private *** reactInstance;
}
-keepclassmembers class com.facebook.react.runtime.ReactInstance {
  private *** javaTimerManager;
}
-keepclassmembers class com.facebook.react.modules.core.JavaTimerManager {
  private *** timerGuard;
  private java.util.PriorityQueue timers;
}
-keepclassmembers class com.facebook.react.modules.core.JavaTimerManager$Timer {
  *** targetTime;
}
