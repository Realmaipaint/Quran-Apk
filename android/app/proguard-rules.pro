-keep class com.getcapacitor.** { *; }
-keep class com.realmaipaint.quran.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keepattributes SourceFile,LineNumberTable
-dontwarn com.getcapacitor.**
-dontwarn androidx.**
