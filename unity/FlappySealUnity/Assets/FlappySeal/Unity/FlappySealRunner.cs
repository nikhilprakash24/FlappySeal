using UnityEngine;

namespace FlappySeal.Host
{
    /// <summary>
    /// The only Unity-specific piece: it starts itself when Play is pressed, feeds time and taps to the
    /// game, and puts the game's canvas on screen in whole-pixel steps. No scene setup is needed.
    /// </summary>
    public sealed class FlappySealRunner : MonoBehaviour
    {
        const string ObjectName = "FlappySeal";

        sealed class PrefsStore : IStore
        {
            public string Get(string key) { return PlayerPrefs.HasKey(key) ? PlayerPrefs.GetString(key) : null; }
            public void Set(string key, string value) { PlayerPrefs.SetString(key, value); PlayerPrefs.Save(); }
        }

        App app;
        Texture2D screen, ink;
        Rect view;
        int scale = 1, lastW, lastH;
        readonly System.Random random = new System.Random();

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot()
        {
            if (GameObject.Find(ObjectName) != null) return;
            var host = new GameObject(ObjectName);
            DontDestroyOnLoad(host);
            host.AddComponent<FlappySealRunner>();
        }

        void Awake()
        {
            Application.targetFrameRate = 60;
            Screen.sleepTimeout = SleepTimeout.NeverSleep;
            if (Camera.main == null)
            {
                // something has to clear the screen each frame, even though the game is drawn as an overlay
                var cam = gameObject.AddComponent<Camera>();
                cam.clearFlags = CameraClearFlags.SolidColor;
                cam.backgroundColor = new Color32(5, 8, 26, 255);
                cam.orthographic = true;
            }
            ink = new Texture2D(1, 1, TextureFormat.RGBA32, false);
            ink.SetPixel(0, 0, new Color32(5, 8, 26, 255));
            ink.Apply();

            var levels = Resources.Load<TextAsset>("levels");
            if (levels == null)
            {
                Debug.LogError("FlappySeal: Resources/levels.json is missing.");
                enabled = false;
                return;
            }
            app = new App(levels.text, new PrefsStore(), App.MaxGameH, () => (uint)random.Next() ^ ((uint)random.Next() << 16));
            foreach (string problem in app.Levels.Problems()) Debug.LogWarning("FlappySeal levels.json: " + problem);
            Layout();
        }

        /// <summary>Fits the game inside the phone's safe area at the largest whole-pixel size.</summary>
        void Layout()
        {
            lastW = Screen.width;
            lastH = Screen.height;
            Rect safe = Screen.safeArea;
            scale = Mathf.Max(1, Mathf.FloorToInt(safe.width / App.UiW));
            while (scale > 1 && safe.height / scale < App.MinGameH * App.UiScale) scale--;
            app.Resize(Mathf.FloorToInt(safe.height / scale) / App.UiScale);
            float w = App.UiW * scale, h = app.Game.H * App.UiScale * scale;
            float safeTop = Screen.height - safe.yMax;
            view = new Rect(safe.x + (safe.width - w) / 2, safeTop + (safe.height - h) / 2, w, h);
        }

        void Update()
        {
            if (app == null) return;
            if (Screen.width != lastW || Screen.height != lastH) Layout();
            app.Advance(Time.unscaledDeltaTime);
        }

        void OnGUI()
        {
            if (app == null) return;
            Event e = Event.current;
            if (e.type == EventType.MouseDown)
            {
                app.Tap(Mathf.FloorToInt((e.mousePosition.x - view.x) / scale), Mathf.FloorToInt((e.mousePosition.y - view.y) / scale));
                e.Use();
            }
            else if (e.type == EventType.KeyDown)
            {
                bool playing = app.Screen == "play";
                switch (e.keyCode)
                {
                    case KeyCode.UpArrow: case KeyCode.W: app.Key("up"); break;
                    case KeyCode.DownArrow: case KeyCode.S: app.Key("down"); break;
                    case KeyCode.P: case KeyCode.Escape: app.Key("pause"); break;
                    case KeyCode.Space: app.Key(playing ? "up" : "confirm"); break;
                    case KeyCode.Return: case KeyCode.KeypadEnter: app.Key("confirm"); break;
                }
            }
            else if (e.type == EventType.Repaint)
            {
                PixelCanvas frame = app.Render();
                if (screen == null || screen.width != frame.W || screen.height != frame.H)
                {
                    screen = new Texture2D(frame.W, frame.H, TextureFormat.RGBA32, false);
                    screen.filterMode = FilterMode.Point;
                    screen.wrapMode = TextureWrapMode.Clamp;
                }
                screen.LoadRawTextureData(frame.Rgba);
                screen.Apply(false);
                GUI.DrawTexture(new Rect(0, 0, Screen.width, Screen.height), ink, ScaleMode.StretchToFill);
                // the canvas stores its top row first and textures store their bottom row first, so flip vertically
                GUI.DrawTextureWithTexCoords(view, screen, new Rect(0, 1, 1, -1));
            }
        }
    }
}
