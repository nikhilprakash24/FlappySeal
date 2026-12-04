using System;
using System.Collections.Generic;

namespace FlappySeal
{
    /// <summary>Where the app keeps the best score and the player's choices between sessions.</summary>
    public interface IStore
    {
        string Get(string key);
        void Set(string key, string value);
    }

    /// <summary>
    /// The whole game as one object: screens, input and the game loop. The host (Unity, or the test
    /// harness) feeds it time and taps and shows the canvas that Render returns.
    /// Screens are drawn at twice the game's resolution so text stays crisp.
    /// </summary>
    public sealed class App
    {
        public const int UiScale = 2;
        public const int UiW = Game.ViewW * UiScale;
        public const int MinGameH = 120, MaxGameH = 184;

        const int Navy = 0x101a3a, Panel = 0x0b1026, Soft = 0xaab4e0, Gold = 0xf7d51d, White = 0xffffff, Dark = 0x212529;
        const string KeyBest = "flappyseal_px_best", KeyAnimal = "flappyseal_selected_character", KeyMap = "flappyseal_px_map", KeyDifficulty = "flappyseal_px_difficulty";

        sealed class AnimalInfo { public string Id, Name, Blurb, Size, Level; public int LevelColor, UnlockAt; public int[] Stats; }

        /// <summary>Unlock scores are placeholders, low enough to reach while the game is being tuned.</summary>
        static readonly AnimalInfo[] Animals =
        {
            new AnimalInfo { Id = "seal", Name = "HARBOR SEAL", Blurb = "BALANCED", Size = "MEDIUM", Level = "MEDIUM", LevelColor = 0xf7d51d, UnlockAt = 0, Stats = new[] { 100, 100, 100 } },
            new AnimalInfo { Id = "otter", Name = "RIVER OTTER", Blurb = "LIGHT, NIMBLE", Size = "SMALL", Level = "HARD", LevelColor = 0xe76e55, UnlockAt = 10, Stats = new[] { 65, 65, 130 } },
            new AnimalInfo { Id = "sealion", Name = "SEA LION", Blurb = "HEAVY, STRONG", Size = "LARGE", Level = "EASY", LevelColor = 0x92cc41, UnlockAt = 25, Stats = new[] { 135, 135, 75 } },
        };

        struct Hit { public int X, Y, W, H; public string Action, Id; }

        public readonly Levels Levels;
        public readonly Game Game;
        public string Screen { get; private set; }
        public string Animal { get; private set; }
        public string Map { get; private set; }
        public string DifficultyId { get; private set; }
        public int Best { get; private set; }
        public int LastScore { get; private set; }

        readonly IStore store;
        readonly Func<uint> seedSource;
        readonly List<Hit> hits = new List<Hit>();
        PixelCanvas frame;
        bool started, newBest;
        double clock;

        public App(string levelsJson, IStore store, int gameHeight, Func<uint> seedSource)
        {
            this.store = store;
            this.seedSource = seedSource;
            Levels = Levels.Parse(levelsJson);
            Game = new Game(Levels, gameHeight);
            Game.OnStart = () => started = true;
            Game.OnGameOver = score =>
            {
                LastScore = score;
                newBest = score > Best;
                if (newBest) { Best = score; store.Set(KeyBest, score.ToString()); }
                Screen = "over";
            };
            int best;
            Best = int.TryParse(store.Get(KeyBest), out best) ? best : 0;
            Animal = Array.Exists(Animals, a => a.Id == store.Get(KeyAnimal)) ? store.Get(KeyAnimal) : "seal";
            if (!Unlocked(Animal)) Animal = "seal";
            string map = store.Get(KeyMap), difficulty = store.Get(KeyDifficulty);
            Map = Levels.Maps.Exists(m => m.Id == map) ? map : Levels.Maps[0].Id;
            DifficultyId = Levels.Difficulties.Exists(d => d.Id == difficulty) ? difficulty : Levels.Difficulty("normal").Id;
            Screen = "menu";
            Resize(gameHeight);
        }

        int UiH { get { return Game.H * UiScale; } }

        bool Unlocked(string id) { return Best >= Array.Find(Animals, a => a.Id == id).UnlockAt; }

        /// <summary>Changes the playfield height. Ignored mid-run so a rotation or resize cannot disturb play.</summary>
        public void Resize(int gameHeight)
        {
            gameHeight = Math.Max(MinGameH, Math.Min(MaxGameH, gameHeight));
            if (Screen == "play" && frame != null) return;
            if (gameHeight != Game.H || frame == null)
            {
                Game.Resize(gameHeight);
                frame = new PixelCanvas(UiW, gameHeight * UiScale);
            }
        }

        public void Advance(double seconds)
        {
            clock += seconds;
            if (Screen == "play") Game.Advance(seconds);
        }

        void Play()
        {
            Screen = "play";
            started = false;
            Game.Start(Animal, Map, DifficultyId, seedSource());
        }

        /// <summary>A tap or click, in screen-canvas pixels.</summary>
        public void Tap(int x, int y)
        {
            foreach (Hit h in hits)
            {
                if (x < h.X || y < h.Y || x >= h.X + h.W || y >= h.Y + h.H) continue;
                Act(h.Action, h.Id);
                return;
            }
            if (Screen == "play") Game.Tap(x < UiW / 2);
        }

        /// <summary>Keyboard or controller input: "up", "down", "pause" or "confirm".</summary>
        public void Key(string key)
        {
            if (Screen == "play")
            {
                if (key == "up") Game.Tap(true);
                else if (key == "down") Game.Tap(false);
                else if (key == "pause") Act("pause", null);
            }
            else if (key == "confirm") Play();
        }

        void Act(string action, string id)
        {
            switch (action)
            {
                case "play": Play(); break;
                case "pause": Game.Paused = !Game.Paused; break;
                case "menu": Screen = "menu"; break;
                case "animals": Screen = "animals"; break;
                case "map": Map = id; store.Set(KeyMap, id); break;
                case "difficulty": DifficultyId = id; store.Set(KeyDifficulty, id); break;
                case "pick":
                    if (Unlocked(id)) { Animal = id; store.Set(KeyAnimal, id); }
                    break;
            }
        }

        // ------------------------------------------------------------------ drawing

        public PixelCanvas Render()
        {
            hits.Clear();
            PixelCanvas c = frame;
            if (Screen == "play")
            {
                Game.Render();
                c.DrawScaled(Game.Canvas, UiScale);
                DrawHud(c);
            }
            else
            {
                c.Fill(Navy, 0, 0, c.W, c.H);
                for (int y = 5; y < c.H; y += 10) for (int x = 5; x < c.W; x += 10) c.Fill(0x2b3a78, x, y);
                if (Screen == "menu") DrawMenu(c);
                else if (Screen == "animals") DrawAnimals(c);
                else DrawOver(c);
            }
            return c;
        }

        static string Pad(int n) { return n.ToString("0000"); }

        void Button(PixelCanvas c, int x, int y, int w, int h, string label, string kind, string action, string id = null, int scale = 1)
        {
            int fill = White, shade = 0xadafbc, text = Dark;
            if (kind == "primary") { fill = 0x209cee; shade = 0x006bb3; text = White; }
            else if (kind == "success") { fill = 0x92cc41; shade = 0x4aa52e; text = White; }
            else if (kind == "warning") { fill = Gold; shade = 0xe59400; text = Dark; }
            c.Fill(Art.Ink, x, y, w, h);
            c.Fill(fill, x + 1, y + 1, w - 2, h - 2);
            c.Fill(shade, x + 1, y + h - 3, w - 2, 2);
            c.Fill(shade, x + w - 3, y + 1, 2, h - 2);
            PixelFont.DrawCentred(c, label, x + w / 2, y + (h - 2 - PixelFont.GlyphH * scale) / 2 + 1, text, scale);
            hits.Add(new Hit { X = x, Y = y, W = w, H = h, Action = action, Id = id });
        }

        static void Box(PixelCanvas c, int x, int y, int w, int h, int border, int thickness = 1)
        {
            c.Fill(border, x, y, w, h);
            c.Fill(Panel, x + thickness, y + thickness, w - thickness * 2, h - thickness * 2);
        }

        static void Bar(PixelCanvas c, int x, int y, int w, int h, double fraction, int color)
        {
            c.Fill(Art.Ink, x, y, w, h);
            c.Fill(White, x + 1, y + 1, w - 2, h - 2);
            c.Fill(color, x + 1, y + 1, Math.Max(0, Math.Min(w - 2, Art.Rd((w - 2) * fraction))), h - 2);
        }

        void DrawMenu(PixelCanvas c)
        {
            int mid = c.W / 2, bottom = c.H;
            PixelFont.DrawCentred(c, "FLAPPY", mid, 10, White, 3, 0x209cee, 2);
            PixelFont.DrawCentred(c, "SEAL", mid, 36, White, 3, 0x209cee, 2);
            PixelFont.DrawCentred(c, "MASTER THE DEPTHS", mid, 62, Soft);

            int stackTop = bottom - 118;
            int scale = stackTop - 76 >= Art.AnimalHeight(Animal) * 3 + 16 ? 3 : 2;
            int aw = Art.AnimalWidth(Animal) * scale, ah = Art.AnimalHeight(Animal) * scale;
            int ay = 74 + Math.Max(0, (stackTop - 74 - ah - 12) / 2);
            Art.DrawAnimal(c, Animal, mid - aw / 2, ay, scale);
            PixelFont.DrawCentred(c, "HI-SCORE " + Pad(Best), mid, ay + ah + 4, Gold);

            int y = stackTop;
            PixelFont.Draw(c, "MAP:", 8, y, Soft);
            PixelFont.Draw(c, Levels.Map(Map).Name, 8 + PixelFont.Width("MAP: "), y, Gold);
            y += 10;
            Row(c, y, Levels.Maps.ConvertAll(m => new[] { m.Id, m.Short }), Map, "success", "map");
            y += 22;
            PixelFont.Draw(c, "DIFFICULTY", 8, y, Soft);
            y += 10;
            Row(c, y, Levels.Difficulties.ConvertAll(d => new[] { d.Id, d.Name }), DifficultyId, "warning", "difficulty");
            y += 22;
            Button(c, 8, y, c.W - 16, 24, "PLAY", "primary", "play", null, 2);
            y += 28;
            Button(c, 8, y, c.W - 16, 18, "CHOOSE ANIMAL", "warning", "animals");
        }

        void Row(PixelCanvas c, int y, List<string[]> options, string selected, string selectedKind, string action)
        {
            int n = options.Count, gap = 4;
            int w = (c.W - 16 - gap * (n - 1)) / n;
            for (int i = 0; i < n; i++)
                Button(c, 8 + i * (w + gap), y, w, 16, options[i][1], options[i][0] == selected ? selectedKind : "default", action, options[i][0]);
        }

        void DrawAnimals(PixelCanvas c)
        {
            Button(c, 6, 6, 16, 16, "<", "default", "menu");
            PixelFont.Draw(c, "CHOOSE YOUR ANIMAL", 28, 10, White);
            int cardH = c.H >= 256 ? 44 : 40, y = 28;
            foreach (AnimalInfo a in Animals)
            {
                bool open = Unlocked(a.Id), selected = a.Id == Animal;
                Box(c, 6, y, c.W - 12, cardH, selected ? Gold : White, selected ? 2 : 1);
                int aw = Art.AnimalWidth(a.Id) * 2, ah = Art.AnimalHeight(a.Id) * 2;
                Art.DrawAnimal(c, a.Id, 6 + (48 - aw) / 2, y + (cardH - ah) / 2, 2, open ? 1 : 0.45);
                PixelFont.Draw(c, a.Name, 56, y + 5, White);
                PixelFont.Draw(c, a.Blurb, 56, y + 15, Soft);
                PixelFont.Draw(c, a.Level, 56, y + 25, a.LevelColor);
                PixelFont.Draw(c, a.Size, 56 + PixelFont.Width(a.Level + " "), y + 25, Soft);
                if (!open) PixelFont.Draw(c, "UNLOCK AT " + a.UnlockAt, 56, y + cardH - 10, Gold);
                hits.Add(new Hit { X = 6, Y = y, W = c.W - 12, H = cardH, Action = "pick", Id = a.Id });
                y += cardH + 3;
            }
            AnimalInfo me = Array.Find(Animals, a => a.Id == Animal);
            Box(c, 6, y, c.W - 12, 38, White);
            string[] names = { "WEIGHT", "POWER", "AGILITY" };
            int[] colors = { 0x209cee, 0x92cc41, Gold };
            for (int i = 0; i < 3; i++)
            {
                PixelFont.Draw(c, names[i], 12, y + 5 + i * 11, White);
                Bar(c, 58, y + 5 + i * 11, 66, 7, me.Stats[i] / 200.0, colors[i]);
                PixelFont.Draw(c, me.Stats[i].ToString(), 128, y + 5 + i * 11, White);
            }
            Button(c, 8, c.H - 32, c.W - 16, 24, "PLAY", "primary", "play", null, 2);
        }

        void DrawHud(PixelCanvas c)
        {
            int mid = c.W / 2;
            Button(c, 6, 6, 18, 16, Game.Paused ? ">" : "II", "default", "pause");
            PixelFont.DrawCentred(c, Pad(Game.Score), mid, 8, Gold, 3, Art.Ink, 2);
            PixelFont.DrawCentred(c, "HI " + Pad(Best), mid, 34, White, 1, Art.Ink);
            if (Game.Paused)
            {
                PixelFont.DrawCentred(c, "PAUSED", mid, c.H / 2, White, 2, Art.Ink, 2);
            }
            else if (!started)
            {
                if ((int)(clock * 2) % 2 == 0) PixelFont.DrawCentred(c, "TAP TO START", mid, c.H - 70, White, 1, Art.Ink);
                PixelFont.Draw(c, "< TAP LEFT", 6, c.H - 50, White, 1, Art.Ink);
                PixelFont.Draw(c, "SWIM UP", 6, c.H - 40, Gold, 1, Art.Ink);
                string r1 = "TAP RIGHT >", r2 = "DIVE";
                PixelFont.Draw(c, r1, c.W - 6 - PixelFont.Width(r1), c.H - 50, White, 1, Art.Ink);
                PixelFont.Draw(c, r2, c.W - 6 - PixelFont.Width(r2), c.H - 40, Gold, 1, Art.Ink);
            }
        }

        void DrawOver(PixelCanvas c)
        {
            int mid = c.W / 2;
            PixelFont.DrawCentred(c, "GAME", mid, 10, White, 3, 0xe76e55, 2);
            PixelFont.DrawCentred(c, "OVER", mid, 36, White, 3, 0xe76e55, 2);
            PixelFont.DrawCentred(c, Levels.Map(Map).Name + " - " + Levels.Difficulty(DifficultyId).Name, mid, 62, Soft);

            Box(c, 8, 76, c.W - 16, 72, White, 2);
            PixelFont.DrawCentred(c, "SCORE", mid, 82, Soft);
            PixelFont.DrawCentred(c, Pad(LastScore), mid, 93, Gold, 4, 0xe76e55, 2);
            PixelFont.DrawCentred(c, "HI-SCORE " + Pad(Best), mid, 126, White);
            PixelFont.DrawCentred(c, newBest ? "NEW RECORD!" : (Best - LastScore + 1) + " MORE TO BEAT IT", mid, 137, newBest ? Gold : Soft);

            AnimalInfo next = Array.Find(Animals, a => !Unlocked(a.Id));
            if (next != null && c.H >= 240)
            {
                Box(c, 8, 153, c.W - 16, 30, White);
                PixelFont.Draw(c, "NEXT: " + next.Name, 14, 158, White);
                string progress = Best + "/" + next.UnlockAt;
                PixelFont.Draw(c, progress, c.W - 14 - PixelFont.Width(progress), 158, Soft);
                Bar(c, 14, 170, c.W - 28, 7, (double)Best / next.UnlockAt, Gold);
            }
            Button(c, 8, c.H - 54, c.W - 16, 24, "PLAY AGAIN", "primary", "play", null, 2);
            int half = (c.W - 16 - 4) / 2;
            Button(c, 8, c.H - 26, half, 18, "ANIMALS", "default", "animals");
            Button(c, 8 + half + 4, c.H - 26, half, 18, "MENU", "default", "menu");
        }
    }
}
