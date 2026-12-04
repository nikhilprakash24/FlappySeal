using System;
using System.Collections.Generic;
using System.IO;
using FlappySeal;

namespace Harness
{
    sealed class MemoryStore : IStore
    {
        readonly Dictionary<string, string> data = new Dictionary<string, string>();
        public string Get(string key) { string v; return data.TryGetValue(key, out v) ? v : null; }
        public void Set(string key, string value) { data[key] = value; }
    }

    static class Program
    {
        /// <summary>Steers toward the middle of the widest open band among the nearest obstacles.</summary>
        static void Bot(Game g)
        {
            if (g.Phase == Game.State.Ready) { g.Tap(true); return; }
            if (g.Phase != Game.State.Playing) return;
            var bands = new List<double[]>();
            int taken = 0;
            foreach (var o in g.Obstacles)
            {
                if (o.X + o.W <= 10 || o.X >= 62) continue;
                foreach (var r in o.Rects(g.Time)) bands.Add(new[] { r.Y - 2, r.Y + r.H + 2 });
                if (++taken == 2) break;
            }
            double target = g.Ceiling + (g.Floor - g.Ceiling) * 0.45;
            if (bands.Count > 0)
            {
                bands.Sort((x, y) => x[0].CompareTo(y[0]));
                double bestLo = g.Ceiling, bestHi = g.Ceiling, cur = g.Ceiling;
                foreach (var b in bands) { if (b[0] - cur > bestHi - bestLo) { bestLo = cur; bestHi = b[0]; } cur = Math.Max(cur, b[1]); }
                if (g.Floor - cur > bestHi - bestLo) { bestLo = cur; bestHi = g.Floor; }
                target = (bestLo + bestHi) / 2;
            }
            double mid = g.PlayerY + g.Animal.H / 2.0;
            if (mid > target + 2 && g.PlayerVy > -0.2) g.Tap(true);
            else if (mid < target - 9 && g.PlayerVy < 0.8) g.Tap(false);
        }

        static int Screens(string json, string outDir)
        {
            uint seed = 12345;
            var store = new MemoryStore();
            store.Set("flappyseal_px_best", "12");
            var app = new App(json, store, 168, () => seed++);
            Png.Save(app.Render(), Path.Combine(outDir, "cs-1-menu.png"), 2);
            app.Tap(78, app.Game.H * 2 - 20);                       // choose animal
            Png.Save(app.Render(), Path.Combine(outDir, "cs-2-animals.png"), 2);
            app.Tap(78, app.Game.H * 2 - 20);                       // play
            app.Advance(0.2);
            Png.Save(app.Render(), Path.Combine(outDir, "cs-3-ready.png"), 2);
            int shot = 4;
            foreach (var map in app.Levels.Maps)
            {
                store.Set("flappyseal_px_map", map.Id);
                var a = new App(json, store, 168, () => seed++);
                a.Key("confirm");
                for (int i = 0; i < 60 * 40 && a.Screen == "play"; i++)
                {
                    Bot(a.Game);
                    a.Advance(Game.StepSeconds);
                    if (i == 60 * 14) Png.Save(a.Render(), Path.Combine(outDir, "cs-" + (shot++) + "-play-" + map.Id + ".png"), 2);
                }
                Console.WriteLine(map.Id + ": bot reached " + a.Game.Score + ", screen " + a.Screen);
                if (map.Id == app.Levels.Maps[0].Id)
                {
                    for (int i = 0; i < 60 * 120 && a.Screen == "play"; i++) a.Advance(Game.StepSeconds);   // let it sink
                    Png.Save(a.Render(), Path.Combine(outDir, "cs-" + (shot++) + "-over.png"), 2);
                }
            }
            return 0;
        }

        static int Sim(string json, string outDir, int runs)
        {
            Levels levels = Levels.Parse(json);
            string[] animals = { "seal", "otter", "sealion" };
            Console.WriteLine("map      difficulty animal    median  best  worst  (obstacles passed, " + runs + " runs each, capped at 3 minutes)");
            foreach (var m in levels.Maps)
                foreach (var d in levels.Difficulties)
                    foreach (string animal in animals)
                    {
                        var scores = new List<int>();
                        for (uint run = 0; run < runs; run++)
                        {
                            var g = new Game(levels, 168);
                            g.Start(animal, m.Id, d.Id, 1000 + run * 7919);
                            for (int i = 0; i < 60 * 180 && g.Phase != Game.State.Over; i++) { Bot(g); g.Step(); }
                            scores.Add(g.Score);
                        }
                        scores.Sort();
                        Console.WriteLine(m.Id.PadRight(8) + " " + d.Id.PadRight(10) + " " + animal.PadRight(9) + " " + scores[scores.Count / 2].ToString().PadLeft(5) + " " + scores[scores.Count - 1].ToString().PadLeft(5) + " " + scores[0].ToString().PadLeft(6));
                    }
            return 0;
        }

        static int Main(string[] args)
        {
            string cmd = args.Length > 0 ? args[0] : "help";
            string outDir = args.Length > 1 ? args[1] : "out";
            Directory.CreateDirectory(outDir);
            string json = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "../../../../FlappySealUnity/Assets/FlappySeal/Resources/levels.json"));
            Levels levels = Levels.Parse(json);
            foreach (string problem in levels.Problems()) Console.WriteLine("PROBLEM " + problem);

            if (cmd == "gallery")
            {
                foreach (var m in levels.Maps) Png.Save(Game.RenderGallery(levels, m.Id), Path.Combine(outDir, "cs-gallery-" + m.Id + ".png"));
                Console.WriteLine("wrote galleries for " + levels.Maps.Count + " maps");
                return 0;
            }
            if (cmd == "screens") return Screens(json, outDir);
            if (cmd == "sim") return Sim(json, outDir, args.Length > 2 ? int.Parse(args[2]) : 20);
            Console.WriteLine("commands: gallery <outDir> | screens <outDir> | sim <outDir> [runsPerSetup]");
            return 1;
        }
    }
}
