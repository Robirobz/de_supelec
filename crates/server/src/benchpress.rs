//! The bench press of the weight room, on the campus walk. The browser plays the set and sends the moments when the
//! player pushed and let go; the server replays them with the same rules, so the count is its own.
use crate::room::Room;
use serde_json::{Value, json};
use sim::benchpress::{Set, in_reach};
use sim::sim::num;

/// How far behind the player the set is replayed (ticks): a push that takes longer to arrive counts late.
const LATE: u64 = 64;

/// Somebody lying on a bench.
pub struct Lift {
    bench: usize,
    begun: u64,
    set: Set,
}

impl Room {
    pub fn on_lift(&mut self, id: u32, msg: &Value) {
        if msg["up"] == 1 {
            self.leave_bench(id);
        } else if let Some(bench) = msg["b"].as_u64() {
            self.lie_down(id, bench as usize);
        } else if let Some(at) = msg["k"].as_u64() {
            let now = self.tick;
            let Some(lift) = self.players.get_mut(&id).and_then(|p| p.lift.as_mut()) else { return };
            lift.replay(at.min(now - lift.begun));
            lift.set.push = msg["on"] == 1;
        }
    }

    /// Also starts a new set for someone who already lies there.
    fn lie_down(&mut self, id: u32, bench: usize) {
        let Some(at) = self.campus.as_ref().and_then(|c| c.benches.get(bench)).copied() else { return };
        let taken = self.players.values().any(|p| p.id != id && p.lift.as_ref().is_some_and(|l| l.bench == bench));
        let begun = self.tick;
        let Some(p) = self.players.get_mut(&id).filter(|p| in_reach(at, p.sim.origin)) else { return };
        if !taken {
            p.lift = Some(Lift { bench, begun, set: Set::default() });
        }
        p.tell(json!({ "e": "lift", "b": bench, "ok": i32::from(!taken) }));
    }

    fn leave_bench(&mut self, id: u32) {
        if let Some(p) = self.players.get_mut(&id) {
            p.lift = None;
        }
    }

    pub fn step_lifts(&mut self) {
        let Some(campus) = &self.campus else { return };
        for p in self.players.values_mut() {
            let Some(lift) = &mut p.lift else { continue };
            if !in_reach(campus.benches[lift.bench], p.sim.origin) {
                p.lift = None; // walked away, or was put back on their feet elsewhere
                p.events.push(json!({ "e": "lift", "up": 1 }));
                continue;
            }
            let over = lift.set.over;
            lift.replay((self.tick - lift.begun).saturating_sub(LATE));
            if lift.set.over && !over {
                p.events.push(json!({ "e": "lift", "reps": lift.set.reps }));
            }
        }
    }

    /// Who lies on which bench, for everybody: [player, bench, height of the bar, repetitions, energy, set in progress].
    pub fn lifts(&self) -> Value {
        let lifts = self.players.values().filter_map(|p| Some((p.id, p.lift.as_ref()?)));
        lifts
            .map(|(id, l)| {
                json!([
                    id,
                    l.bench,
                    num((l.set.h * 1000.0).round() / 1000.0),
                    l.set.reps,
                    num(l.set.energy.round()),
                    i32::from(l.set.begun && !l.set.over)
                ])
            })
            .collect()
    }
}

impl Lift {
    fn replay(&mut self, to: u64) {
        while self.set.ticks < to && !self.set.over {
            self.set.step();
        }
    }
}
