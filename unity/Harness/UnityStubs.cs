// Stand-ins for the handful of Unity types the host scripts use, so they can be compiled here
// without the Unity editor. These check spelling and types only; they are never shipped or run.
using System;

namespace UnityEngine
{
    public class Object { public static void DontDestroyOnLoad(Object o) { } }
    public class Component : Object { public GameObject gameObject; }
    public class Behaviour : Component { public bool enabled; }
    public class MonoBehaviour : Behaviour { }
    public class GameObject : Object
    {
        public GameObject(string name) { }
        public static GameObject Find(string name) { return null; }
        public T AddComponent<T>() where T : Component, new() { return new T(); }
    }
    public struct Color32 { public Color32(byte r, byte g, byte b, byte a) { } public static implicit operator Color(Color32 c) { return new Color(); } }
    public struct Color { }
    public struct Vector2 { public float x, y; }
    public struct Rect
    {
        public float x, y, width, height;
        public Rect(float x, float y, float width, float height) { this.x = x; this.y = y; this.width = width; this.height = height; }
        public float yMax { get { return y + height; } }
    }
    public enum CameraClearFlags { SolidColor }
    public class Camera : Behaviour { public static Camera main; public CameraClearFlags clearFlags; public Color backgroundColor; public bool orthographic; }
    public enum TextureFormat { RGBA32 }
    public enum FilterMode { Point }
    public enum TextureWrapMode { Clamp }
    public class Texture : Object { public int width, height; public FilterMode filterMode; public TextureWrapMode wrapMode; }
    public class Texture2D : Texture
    {
        public Texture2D(int w, int h, TextureFormat f, bool mip) { width = w; height = h; }
        public void SetPixel(int x, int y, Color c) { }
        public void Apply() { }
        public void Apply(bool mip) { }
        public void LoadRawTextureData(byte[] data) { }
    }
    public class TextAsset : Object { public string text; }
    public static class Resources { public static T Load<T>(string path) where T : Object { return null; } }
    public static class PlayerPrefs
    {
        public static bool HasKey(string k) { return false; }
        public static string GetString(string k) { return null; }
        public static void SetString(string k, string v) { }
        public static void Save() { }
    }
    public static class Application { public static int targetFrameRate; }
    public static class SleepTimeout { public const int NeverSleep = -1; }
    public static class Screen { public static int width, height, sleepTimeout; public static Rect safeArea; }
    public static class Time { public static float unscaledDeltaTime; }
    public static class Debug { public static void Log(object o) { } public static void LogError(object o) { } public static void LogWarning(object o) { } }
    public static class Mathf
    {
        public static int Max(int a, int b) { return Math.Max(a, b); }
        public static int FloorToInt(float f) { return (int)Math.Floor(f); }
    }
    public enum EventType { MouseDown, KeyDown, Repaint }
    public enum KeyCode { UpArrow, DownArrow, W, S, P, Escape, Space, Return, KeypadEnter }
    public class Event { public static Event current; public EventType type; public Vector2 mousePosition; public KeyCode keyCode; public void Use() { } }
    public enum ScaleMode { StretchToFill }
    public static class GUI
    {
        public static void DrawTexture(Rect r, Texture t, ScaleMode m) { }
        public static void DrawTextureWithTexCoords(Rect r, Texture t, Rect uv) { }
    }
    public enum RuntimeInitializeLoadType { AfterSceneLoad }
    [AttributeUsage(AttributeTargets.Method)]
    public sealed class RuntimeInitializeOnLoadMethodAttribute : Attribute { public RuntimeInitializeOnLoadMethodAttribute(RuntimeInitializeLoadType t) { } }
    public enum UIOrientation { Portrait }
    namespace SceneManagement { public struct Scene { } }
}

namespace UnityEditor
{
    [AttributeUsage(AttributeTargets.Method)]
    public sealed class MenuItemAttribute : Attribute { public MenuItemAttribute(string path) { } }
    public static class PlayerSettings { public static string productName; public static UnityEngine.UIOrientation defaultInterfaceOrientation; }
    public class EditorBuildSettingsScene { public EditorBuildSettingsScene(string path, bool enabled) { } }
    public static class EditorBuildSettings { public static EditorBuildSettingsScene[] scenes; }
    namespace SceneManagement
    {
        public enum NewSceneSetup { DefaultGameObjects }
        public enum NewSceneMode { Single }
        public static class EditorSceneManager
        {
            public static bool SaveCurrentModifiedScenesIfUserWantsTo() { return true; }
            public static UnityEngine.SceneManagement.Scene NewScene(NewSceneSetup s, NewSceneMode m) { return default(UnityEngine.SceneManagement.Scene); }
            public static bool SaveScene(UnityEngine.SceneManagement.Scene scene, string path) { return true; }
        }
    }
}
