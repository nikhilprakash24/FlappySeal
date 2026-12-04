using System;
using System.Collections.Generic;

namespace FlappySeal
{
    public sealed class Current
    {
        public double X, Force;
        public int W;
    }

    /// <summary>
    /// The game loop, ported from src/pixel/game.ts: one low-resolution canvas, fixed 60 Hz steps.
    /// Everything about what appears where comes from levels.json.
    /// </summary>
    public sealed class Game
    {
        public const int ViewW = 78;
        const int PlayerX = 12;
        public const double StepSeconds = 1.0 / 60;

        // Seal baseline in game pixels per step; other animals scale from these.
        const double BaseGravity = 0.11, BaseImpulse = 1.75, BaseMaxV = 2.3, Drag = 0.985;

        /// <summary>Each animal's physics relative to the seal: gravity, swim up, dive, top speed.</summary>
        static readonly Dictionary<string, double[]> AnimalPhysics = new Dictionary<string, double[]>
        {
            { "seal", new[] { 1.0, 1.0, 1.0, 1.0 } },
            { "otter", new[] { 0.65, 0.65, 0.65, 0.8 } },
            { "sealion", new[] { 1.35, 1.35, 1.35, 1.2 } },
        };

        public enum State { Ready, Playing, Dying, Over }

        public int H { get; private set; }
        public PixelCanvas Canvas { get; private set; }
        public State Phase { get; private set; }
        public bool Paused;
        public int Score { get; private set; }
        public Action OnStart;
        public Action<int> OnScore;
        public Action<int> OnGameOver;

        readonly Levels levels;
        MapConfig map;
        Difficulty diff;
        Theme theme;
        AnimalArt art;
        double gravity, up, down, maxV;
        Func<double> rnd;
        double y, vy, t, scroll, sinceSpawn, spacing, acc, inCurrent;
        int spawned, dying;
        public readonly List<Obstacle> Obstacles = new List<Obstacle>();
        public readonly List<Current> Currents = new List<Current>();
        PixelCanvas mask;

        public Game(Levels levels, int height)
        {
            this.levels = levels;
            Phase = State.Over;
            Resize(height);
        }

        public void Resize(int height)
        {
            H = height;
            Canvas = new PixelCanvas(ViewW, height);
            mask = null;
        }

        public double Time { get { return t; } }
        public double PlayerY { get { return y; } }
        public double PlayerVy { get { return vy; } }
        public AnimalArt Animal { get { return art; } }
        public int Floor { get { return H - Art.FloorH; } }
        public int Ceiling { get { return theme.Ceiling; } }

        /// <summary>Small seeded generator, identical to the web build's, so a run can be reproduced from its seed.</summary>
        public static Func<double> Mulberry32(uint seed)
        {
            uint a = seed;
            return () =>
            {
                unchecked
                {
                    a += 0x6d2b79f5u;
                    uint x = a;
                    x = (x ^ (x >> 15)) * (x | 1u);
                    x ^= x + (x ^ (x >> 7)) * (x | 61u);
                    return (x ^ (x >> 14)) / 4294967296.0;
                }
            };
        }

        public void Start(string animal, string mapId, string difficultyId, uint seed)
        {
            double[] p = AnimalPhysics.ContainsKey(animal) ? AnimalPhysics[animal] : AnimalPhysics["seal"];
            art = Art.Animal(animal);
            gravity = BaseGravity * p[0];
            up = BaseImpulse * p[1];
            down = BaseImpulse * p[2];
            maxV = BaseMaxV * p[3];
            map = levels.Map(mapId);
            diff = levels.Difficulty(difficultyId);
            theme = Art.Themes[map.Theme];
            rnd = Mulberry32(seed);
            y = Art.Rd(H * 0.4);
            vy = 0; scroll = 0; sinceSpawn = 0; spacing = 40; spawned = 0; dying = 0; inCurrent = 0; acc = 0;
            Score = 0;
            Obstacles.Clear();
            Currents.Clear();
            Phase = State.Ready;
            Paused = false;
        }

        public void Tap(bool swimUp)
        {
            if (Paused) return;
            if (Phase == State.Ready)
            {
                Phase = State.Playing;
                if (OnStart != null) OnStart();
            }
            if (Phase != State.Playing) return;
            vy = swimUp ? -up : down;
        }

        /// <summary>Advances by real time, running as many fixed steps as have come due.</summary>
        public void Advance(double seconds)
        {
            acc += Math.Min(0.1, seconds);
            while (acc >= StepSeconds)
            {
                if (!Paused) Step();
                acc -= StepSeconds;
            }
        }

        double Speed { get { return Math.Min(map.ScrollMax, map.ScrollStart + spawned * map.ScrollPerObstacle) * diff.Speed; } }

        double Range(double[] r) { return r[0] + (r[1] - r[0]) * rnd(); }

        public void Step()
        {
            if (art == null) return;
            t += StepSeconds;
            if (Phase == State.Ready)
            {
                scroll += 0.25;
                y = Art.Rd(H * 0.4) + Math.Sin(t * 3) * 2;
                return;
            }
            if (Phase == State.Dying)
            {
                vy = Math.Min(3, vy + 0.2);
                y = Math.Min(Floor - art.H + 2, y + vy);
                if (--dying <= 0)
                {
                    Phase = State.Over;
                    if (OnGameOver != null) OnGameOver(Score);
                }
                return;
            }
            if (Phase != State.Playing) return;

            double v = Speed;
            double centreX = PlayerX + art.W / 2.0;
            double push = 0;
            foreach (var c in Currents)
            {
                c.X -= v;
                if (centreX >= c.X && centreX <= c.X + c.W) push += c.Force;
            }
            Currents.RemoveAll(c => c.X + c.W <= -2);
            inCurrent = push;

            vy = Math.Max(-maxV, Math.Min(maxV, (vy + gravity + push) * Drag));
            y += vy;
            double top = theme.Ceiling - art.Hit.Y;
            if (y < top) { y = top; vy = Math.Max(0, vy); }

            scroll += v;
            sinceSpawn += v;
            if (sinceSpawn >= spacing) Spawn();

            double mx = PlayerX + art.Hit.X, my = y + art.Hit.Y, mw = art.Hit.W, mh = art.Hit.H;
            bool hit = my + mh >= Floor;
            foreach (var o in Obstacles)
            {
                o.X -= v;
                if (o.Update != null) o.Update(o, PlayerX + art.W);
                if (!o.Passed && o.X + o.W < PlayerX)
                {
                    o.Passed = true;
                    Score++;
                    if (OnScore != null) OnScore(Score);
                }
                if (hit || o.X > mx + mw || o.X + o.W < mx) continue;
                foreach (var r in o.Rects(t))
                {
                    double rx = o.X + r.X;
                    if (mx < rx + r.W && mx + mw > rx && my < r.Y + r.H && my + mh > r.Y) { hit = true; break; }
                }
            }
            Obstacles.RemoveAll(o => o.X + o.W <= -4);
            if (hit)
            {
                Phase = State.Dying;
                dying = 50;
                vy = -1.2;
            }
        }

        /// <summary>Weighted draw from the map's piece table; hazards scale with difficulty.</summary>
        PieceEntry PickPiece(int n)
        {
            if (n < map.OpenerCount) return new PieceEntry { Piece = map.OpenerPiece, Weight = 1 };
            var pool = new List<PieceEntry>();
            var weights = new List<double>();
            double total = 0;
            foreach (var p in map.Pieces)
            {
                if (p.From > n || p.Weight <= 0) continue;
                double w = p.Weight * (p.Hazard ? diff.Hazards : 1);
                pool.Add(p); weights.Add(w); total += w;
            }
            double roll = rnd() * total;
            for (int i = 0; i < pool.Count; i++)
            {
                roll -= weights[i];
                if (roll <= 0) return pool[i];
            }
            return pool[pool.Count - 1];
        }

        void Spawn()
        {
            int n = spawned++;
            PieceEntry entry = PickPiece(n);
            PieceDef def = Art.Pieces[entry.Piece];
            int top = theme.Ceiling;
            double water = Floor - top;

            double gap = Math.Max(map.GapMin, map.GapStart - n * map.GapShrink) * diff.Gap + Math.Max(0, art.Hit.H - 6);
            double margin = gap / 2 + map.GapEdgeMargin;
            double centre = top + margin + rnd() * Math.Max(1, water - margin * 2);
            double py = top + water * Range(entry.Y ?? new[] { 0.2, 0.75 });

            var ctx = new PieceCtx
            {
                H = H, Ceiling = top,
                GapTop = Art.Rd(centre - gap / 2), GapBottom = Art.Rd(centre + gap / 2),
                Y = py,
                Seed = (uint)(rnd() * 4294967296.0),
                Num = (name, low, high) =>
                {
                    object value;
                    if (entry.Raw.TryGetValue(name, out value))
                    {
                        var list = value as List<object>;
                        if (list != null) return Range(new[] { (double)list[0], (double)list[1] });
                        if (value is double) return (double)value;
                    }
                    return Range(new[] { low, high });
                },
            };
            Obstacle o = def.Build(ctx);
            o.X = ViewW + 2;
            Obstacles.Add(o);
            sinceSpawn = 0;
            spacing = Range(def.IsGap ? map.AfterGap : map.AfterFloat) * diff.Spacing + o.W / 2.0;

            // a current may fill part of the open stretch that follows
            double room = spacing - o.W - 10;
            if (n >= Math.Max(map.OpenerCount, map.CurrentFrom) && room >= map.CurrentWidth[0] && rnd() < map.CurrentChance * diff.Currents)
            {
                int w = Art.Rd(Math.Min(room, Range(map.CurrentWidth)));
                bool isUp = rnd() < map.CurrentUpChance;
                double x = o.X + o.W + 5 + rnd() * (room - w);
                Currents.Add(new Current { X = x, W = w, Force = isUp ? -Range(map.CurrentUp) : Range(map.CurrentDown) });
            }
        }

        PixelCanvas Darkness()
        {
            if (mask == null)
            {
                mask = new PixelCanvas(ViewW * 2, H * 2);
                Art.DrawDarkness(mask, ViewW * 2, H * 2, ViewW, H);
            }
            return mask;
        }

        /// <summary>Paints the current frame onto Canvas.</summary>
        public void Render()
        {
            if (art == null) return;
            PixelCanvas c = Canvas;
            int shake = Phase == State.Dying && dying > 38 ? (dying % 2 != 0 ? 1 : -1) : 0;
            PixelCanvas target = c;
            if (shake != 0) target = new PixelCanvas(ViewW, H);

            theme.Background(target, ViewW, H, scroll, t);
            bool light = map.Theme == "ice";
            if (!theme.Dark) foreach (var cur in Currents) Art.DrawCurrent(target, cur.X, cur.W, H, cur.Force, t, light);
            foreach (var o in Obstacles) o.Draw(target, o.X, t);

            bool fast = Math.Abs(vy) > 0.8 || inCurrent != 0;
            int frame = Phase == State.Dying ? 1 : (int)Math.Floor(t * (fast ? 10 : 5)) % 2;
            int px = PlayerX, py = Art.Rd(y);
            target.Draw(art.Frames[frame], px, py);

            if (theme.Dark)
            {
                target.Draw(Darkness(), Art.Rd(px + art.W / 2.0 - ViewW), Art.Rd(py + art.H / 2.0 - H));
                foreach (var cur in Currents) Art.DrawCurrent(target, cur.X, cur.W, H, cur.Force, t, false);
                if (theme.Glow != null) theme.Glow(target, ViewW, H, scroll, t);
                foreach (var o in Obstacles) if (o.Glow != null) o.Glow(target, o.X, t);
            }
            if (Phase == State.Dying && dying > 44) target.Fill(0xffffff, 0.75, 0, 0, ViewW, H);
            if (shake != 0)
            {
                c.Fill(Art.Ink, 0, 0, ViewW, H);
                c.Draw(target, shake, 0);
            }
        }

        /// <summary>A still strip showing every piece a map can spawn, matching the web build's gallery.</summary>
        public static PixelCanvas RenderGallery(Levels levels, string mapId)
        {
            MapConfig m = levels.Map(mapId);
            Theme theme = Art.Themes[m.Theme];
            const int H = 150;
            var names = new List<string> { m.OpenerPiece };
            foreach (var p in m.Pieces) if (!names.Contains(p.Piece)) names.Add(p.Piece);
            int W = 20 + names.Count * 46 + (m.CurrentChance > 0 ? 70 : 0);
            var c = new PixelCanvas(W, H);
            theme.Background(c, W, H, 40, 1.2);
            if (m.CurrentChance > 0)
            {
                Art.DrawCurrent(c, W - 64, 24, H, -0.1, 1.2, false);
                Art.DrawCurrent(c, W - 32, 24, H, 0.07, 1.2, false);
            }
            var obstacles = new List<Obstacle>();
            for (int i = 0; i < names.Count; i++)
            {
                PieceEntry entry = m.Pieces.Find(p => p.Piece == names[i]);
                var ctx = new PieceCtx
                {
                    H = H, Ceiling = theme.Ceiling, GapTop = 44 + (i % 2) * 8, GapBottom = 92 + (i % 2) * 8, Y = 60 + (i % 3) * 12,
                    Seed = (uint)(1000 + i * 7919),
                    Num = (key, low, high) =>
                    {
                        object value;
                        var list = entry != null && entry.Raw.TryGetValue(key, out value) ? value as List<object> : null;
                        return list != null ? ((double)list[0] + (double)list[1]) / 2 : (low + high) / 2;
                    },
                };
                Obstacle o = Art.Pieces[names[i]].Build(ctx);
                o.X = 14 + i * 46;
                obstacles.Add(o);
            }
            foreach (var o in obstacles) o.Draw(c, o.X, 1.2);
            if (theme.Dark)
            {
                if (theme.Glow != null) theme.Glow(c, W, H, 40, 1.2);
                foreach (var o in obstacles) if (o.Glow != null) o.Glow(c, o.X, 1.2);
            }
            return c;
        }
    }
}
