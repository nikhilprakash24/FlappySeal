using System;
using System.Collections.Generic;

namespace FlappySeal
{
    public sealed class Difficulty
    {
        public string Id, Name;
        public double Gap, Speed, Spacing, Hazards, Currents;
    }

    /// <summary>One row of a map's spawn table. Piece-specific ranges stay in Raw and are read by name.</summary>
    public sealed class PieceEntry
    {
        public string Piece;
        public double Weight;
        public bool Hazard;
        public int From;
        public double[] Y;
        public Dictionary<string, object> Raw = new Dictionary<string, object>();
    }

    public sealed class MapConfig
    {
        public string Id, Name, Short, Theme;
        public double ScrollStart, ScrollMax, ScrollPerObstacle;
        public double GapStart, GapMin, GapShrink, GapEdgeMargin;
        public int OpenerCount;
        public string OpenerPiece;
        public double[] AfterGap, AfterFloat;
        public List<PieceEntry> Pieces = new List<PieceEntry>();
        public double CurrentChance, CurrentUpChance;
        public int CurrentFrom;
        public double[] CurrentWidth, CurrentUp, CurrentDown;
    }

    /// <summary>levels.json, the tuning file shared with the web build. Order of maps and difficulties is kept.</summary>
    public sealed class Levels
    {
        public readonly List<Difficulty> Difficulties = new List<Difficulty>();
        public readonly List<MapConfig> Maps = new List<MapConfig>();

        public Difficulty Difficulty(string id)
        {
            return Difficulties.Find(d => d.Id == id) ?? Difficulties.Find(d => d.Id == "normal") ?? Difficulties[0];
        }

        public MapConfig Map(string id)
        {
            return Maps.Find(m => m.Id == id) ?? Maps[0];
        }

        public static Levels Parse(string json)
        {
            var root = (Dictionary<string, object>)MiniJson.Parse(json);
            var levels = new Levels();
            foreach (var kv in (Dictionary<string, object>)root["difficulties"])
            {
                var d = (Dictionary<string, object>)kv.Value;
                levels.Difficulties.Add(new Difficulty
                {
                    Id = kv.Key, Name = (string)d["name"], Gap = Num(d, "gap", 1), Speed = Num(d, "speed", 1),
                    Spacing = Num(d, "spacing", 1), Hazards = Num(d, "hazards", 1), Currents = Num(d, "currents", 1),
                });
            }
            foreach (var kv in (Dictionary<string, object>)root["maps"])
            {
                var m = (Dictionary<string, object>)kv.Value;
                var scroll = (Dictionary<string, object>)m["scroll"];
                var gap = (Dictionary<string, object>)m["gap"];
                var openers = (Dictionary<string, object>)m["openers"];
                var spacing = (Dictionary<string, object>)m["spacing"];
                var cur = (Dictionary<string, object>)m["currents"];
                var map = new MapConfig
                {
                    Id = kv.Key, Name = (string)m["name"], Short = (string)m["short"], Theme = (string)m["theme"],
                    ScrollStart = Num(scroll, "start", 0.5), ScrollMax = Num(scroll, "max", 0.85), ScrollPerObstacle = Num(scroll, "perObstacle", 0),
                    GapStart = Num(gap, "start", 48), GapMin = Num(gap, "min", 34), GapShrink = Num(gap, "shrinkPerObstacle", 0), GapEdgeMargin = Num(gap, "edgeMargin", 10),
                    OpenerCount = (int)Num(openers, "count", 0), OpenerPiece = (string)openers["piece"],
                    AfterGap = Range(spacing["afterGap"]), AfterFloat = Range(spacing["afterFloat"]),
                    CurrentChance = Num(cur, "chance", 0), CurrentUpChance = Num(cur, "upChance", 0.5), CurrentFrom = (int)Num(cur, "from", 0),
                    CurrentWidth = Range(cur["width"]), CurrentUp = Range(cur["up"]), CurrentDown = Range(cur["down"]),
                };
                foreach (object o in (List<object>)m["pieces"])
                {
                    var p = (Dictionary<string, object>)o;
                    map.Pieces.Add(new PieceEntry
                    {
                        Piece = (string)p["piece"], Weight = Num(p, "weight", 0), Hazard = p.ContainsKey("hazard") && (bool)p["hazard"],
                        From = (int)Num(p, "from", 0), Y = p.ContainsKey("y") ? Range(p["y"]) : null, Raw = p,
                    });
                }
                levels.Maps.Add(map);
            }
            return levels;
        }

        private static double Num(Dictionary<string, object> d, string key, double fallback)
        {
            object v;
            return d.TryGetValue(key, out v) && v is double ? (double)v : fallback;
        }

        private static double[] Range(object value)
        {
            var list = (List<object>)value;
            return new[] { (double)list[0], (double)list[1] };
        }

        /// <summary>Problems in the tuning file that would otherwise only show up mid-game.</summary>
        public List<string> Problems()
        {
            var problems = new List<string>();
            foreach (var m in Maps)
            {
                if (!Art.Themes.ContainsKey(m.Theme)) problems.Add(m.Id + ": unknown theme \"" + m.Theme + "\"");
                if (!Art.Pieces.ContainsKey(m.OpenerPiece)) problems.Add(m.Id + ": unknown opener piece \"" + m.OpenerPiece + "\"");
                foreach (var p in m.Pieces)
                    if (!Art.Pieces.ContainsKey(p.Piece)) problems.Add(m.Id + ": unknown piece \"" + p.Piece + "\"");
                if (m.GapMin > m.GapStart) problems.Add(m.Id + ": gap.min is larger than gap.start");
            }
            return problems;
        }
    }
}
