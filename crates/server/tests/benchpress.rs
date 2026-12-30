//! The bench press of the weight room: who may lie down, and a count nobody can make up.
mod common;
use common::{Drive, Ear, join, room};
use serde_json::{Value, json};
use server::room::Room;
use sim::constants::btn;

fn benches(r: &Room) -> Vec<[f64; 3]> {
    r.campus.as_ref().unwrap().benches.clone()
}
/// Someone standing next to a bench, feet on the floor.
fn beside(r: &mut Room, name: &str, bench: usize) -> (u32, Ear) {
    let (id, ear) = join(r, name);
    let [x, y, z] = benches(r)[bench];
    r.put(id, [x - 50.0, y, z + 36.1]);
    (id, ear)
}
fn lifts(ear: &Ear) -> Value {
    ear.of_type("s").last().unwrap()["lifts"].clone()
}
fn results(ear: &Ear) -> Vec<Value> {
    ear.events("pev", "lift").into_iter().filter(|e| e["reps"].is_number()).collect()
}
/// A steady rhythm, as sent by the browser: the bar leaves its rack, goes down for 62 ticks, up for 82.
fn rhythm(r: &mut Room, id: u32, times: u64) {
    r.say(id, json!({ "t": "lift", "k": 0, "on": 1 }));
    r.steps(2);
    for i in 0..times {
        r.say(id, json!({ "t": "lift", "k": i * 144 + 2, "on": 0 }));
        r.steps(62);
        r.say(id, json!({ "t": "lift", "k": i * 144 + 64, "on": 1 }));
        r.steps(82);
    }
}

#[test]
fn the_server_counts_the_repetitions_and_everybody_sees_them() {
    let mut r = room("campus");
    let (a, ear) = beside(&mut r, "Alice", 0);
    let (_, bob) = join(&mut r, "Bob");
    r.say(a, json!({ "t": "lift", "b": 0 }));
    rhythm(&mut r, a, 3);
    r.steps(66);
    assert_eq!(ear.events("pev", "lift")[0], json!({ "e": "lift", "b": 0, "ok": 1 }));
    let seen = lifts(&bob);
    assert_eq!((&seen[0][0], &seen[0][1], &seen[0][3]), (&json!(a), &json!(0), &json!(3)));
    r.seconds(60.0); // at arm's length all along: the energy runs out
    assert_eq!(results(&ear), [json!({ "e": "lift", "reps": 3 })]);
    r.say(a, json!({ "t": "lift", "b": 0 }));
    r.steps(4);
    assert_eq!(lifts(&bob)[0][3], 0, "a new set");
    r.say(a, json!({ "t": "lift", "up": 1 }));
    r.steps(4);
    assert_eq!(lifts(&bob), json!([]));
}

#[test]
fn a_push_that_travels_for_half_a_second_counts_when_it_was_made() {
    let mut r = room("campus");
    let (a, _) = beside(&mut r, "Alice", 0);
    let (_, bob) = join(&mut r, "Bob");
    r.say(a, json!({ "t": "lift", "b": 0 }));
    r.steps(32); // everything the browser says from here is half a second old
    rhythm(&mut r, a, 4);
    r.steps(40);
    assert_eq!(lifts(&bob)[0][3], 4);
    assert!(lifts(&bob)[0][4].as_f64().unwrap() > 80.0, "the bar never fell on the chest");
}

#[test]
fn nobody_lifts_faster_than_time_goes() {
    let mut r = room("campus");
    let (a, ear) = beside(&mut r, "Alice", 0);
    r.say(a, json!({ "t": "lift", "b": 0 }));
    r.say(a, json!({ "t": "lift", "k": 0, "on": 1 }));
    for i in 0..20 {
        r.say(a, json!({ "t": "lift", "k": i * 144, "on": 0 }));
        r.say(a, json!({ "t": "lift", "k": i * 144 + 58, "on": 1 }));
    }
    for k in [json!(-1), json!(1e30), json!("x"), Value::Null, json!(u64::MAX)] {
        r.say(a, json!({ "t": "lift", "k": k, "on": 1 }));
        r.say(a, json!({ "t": "lift", "b": k }));
    }
    r.steps(4);
    assert_eq!(lifts(&ear)[0][3], 0);
}

#[test]
fn one_person_per_bench_close_to_it_and_only_on_the_campus() {
    let mut r = room("campus");
    assert_eq!(benches(&r).len(), 2);
    let (a, _) = beside(&mut r, "Alice", 0);
    let (b, bob) = beside(&mut r, "Bob", 0);
    r.say(a, json!({ "t": "lift", "b": 0 }));
    r.say(b, json!({ "t": "lift", "b": 0 }));
    r.say(b, json!({ "t": "lift", "b": 1 })); // too far
    r.steps(4);
    assert_eq!(bob.events("pev", "lift"), [json!({ "e": "lift", "b": 0, "ok": 0 })]);
    assert_eq!(lifts(&bob).as_array().unwrap().len(), 1);
    r.remove_player(a, "leave");
    r.say(b, json!({ "t": "lift", "b": 0 }));
    r.steps(4);
    assert_eq!(lifts(&bob)[0][0], b);
    let [x, y, z] = benches(&r)[0];
    r.put(b, [x, y - 300.0, z + 36.1]);
    r.steps(4);
    assert_eq!(lifts(&bob), json!([]), "one cannot lift from the other end of the room");
    assert_eq!(bob.events("pev", "lift").last().unwrap(), &json!({ "e": "lift", "up": 1 }));

    let mut match_room = room("ecole");
    let (c, ear) = join(&mut match_room, "Carl");
    match_room.say(c, json!({ "t": "lift", "b": 0 }));
    match_room.steps(4);
    assert!(ear.events("pev", "lift").is_empty());
}

#[test]
fn whoever_lies_on_a_bench_does_not_block_the_way_beside_it() {
    let mut r = room("campus");
    let (a, _) = beside(&mut r, "Alice", 0);
    let (b, _) = join(&mut r, "Bob");
    let [x, y, z] = benches(&r)[0];
    let walk = |r: &mut Room| {
        r.put(b, [x - 50.0, y - 60.0, z + 36.1]);
        for _ in 0..64 {
            r.press(b, btn::FORWARD, 0.0, 90.0);
            r.step();
        }
        r.p(b).sim.origin[1] - y
    };
    assert!(walk(&mut r) < 0.0, "Alice stands in the way");
    r.say(a, json!({ "t": "lift", "b": 0 }));
    assert!(walk(&mut r) > 40.0, "Alice lies on the bench");
}
