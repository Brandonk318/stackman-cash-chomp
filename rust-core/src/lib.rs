//! STACKMAN: CASH CHOMP — Compiled Rust/WebAssembly Hot-Loop Physics, Traffic, Rival AI & Coin Kernel
//! Zero heap allocations per frame for rock-solid mobile 60fps with zero GC pauses.

const MAX_TRAFFIC: usize = 32;
const MAX_RIVALS: usize = 8;
const MAX_COINS: usize = 1024;

// Static linear-memory buffers shared directly with JS Float32Array/Int32Array views (0 allocations/frame)
// Player state: [px, vx, py, vy, landed_flag]
static mut PLAYER_BUF: [f32; 8] = [0.0; 8];

// Traffic stride = 8 floats: [x, z, dir, speed, width, length, roof_y, active_flag (1=alive, 0=blasted/cooldown)]
static mut TRAFFIC_BUF: [f32; MAX_TRAFFIC * 8] = [0.0; MAX_TRAFFIC * 8];
// Traffic hit result: [hit_index (-1 if none), hit_type (0=none, 1=roof_vault, 2=direct, 3=scrape)]
static mut TRAFFIC_HIT_OUT: [i32; 4] = [-1, 0, 0, 0];

// Rival stride = 10 floats:
// [x, y, z, vy, speed, target_x, lane_timer, surge_timer, surge_cd, flags_mask]
// flags_mask bits: bit0=is_remote, bit1=has_bag, bit2=snatch_flash>0, bit3=slow_timer>0
static mut RIVAL_BUF: [f32; MAX_RIVALS * 10] = [0.0; MAX_RIVALS * 10];

// Coin stride = 4 floats: [x, y, z, active (1=available, 0=collected)]
static mut COIN_BUF: [f32; MAX_COINS * 4] = [0.0; MAX_COINS * 4];
static mut COIN_COLLECTED_OUT: [i32; 64] = [0; 64];

#[inline(always)]
fn clamp_f32(v: f32, lo: f32, hi: f32) -> f32 {
    if v < lo {
        lo
    } else if v > hi {
        hi
    } else {
        v
    }
}

#[inline(always)]
fn lerp_f32(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

#[no_mangle]
pub extern "C" fn get_player_buf_ptr() -> *mut f32 {
    unsafe { PLAYER_BUF.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn get_traffic_buf_ptr() -> *mut f32 {
    unsafe { TRAFFIC_BUF.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn get_traffic_hit_out_ptr() -> *mut i32 {
    unsafe { TRAFFIC_HIT_OUT.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn get_rival_buf_ptr() -> *mut f32 {
    unsafe { RIVAL_BUF.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn get_coin_buf_ptr() -> *mut f32 {
    unsafe { COIN_BUF.as_mut_ptr() }
}

#[no_mangle]
pub extern "C" fn get_coin_collected_out_ptr() -> *mut i32 {
    unsafe { COIN_COLLECTED_OUT.as_mut_ptr() }
}

/// Hot-loop player lateral 3-lane snapping + vertical jump/jet/glide gravity physics in Rust/WASM
#[no_mangle]
pub extern "C" fn step_player_physics(
    dt: f32,
    target_x: f32,
    snap_speed: f32,
    airborne: i32,
    jet_mode: i32,
    glide_mode: i32,
    ramp_y: f32,
    world_time: f32,
    wall_or_grind: i32,
) {
    unsafe {
        let mut px = PLAYER_BUF[0];
        let mut vx = PLAYER_BUF[1];
        let mut py = PLAYER_BUF[2];
        let mut vy = PLAYER_BUF[3];
        let mut landed = 0.0_f32;

        // 1. Crisp Subway-Surfers lateral lane snap
        if wall_or_grind == 0 {
            let diff = target_x - px;
            let desired_vx = clamp_f32(diff * snap_speed, -40.0, 40.0);
            vx = lerp_f32(vx, desired_vx, clamp_f32(dt * 24.0, 0.0, 1.0));
            px += vx * dt;
            if (target_x - px).abs() < 0.04 {
                px = target_x;
                vx = 0.0;
            }
        }

        // 2. Vertical Jet / Glide / Jump gravity integration
        if wall_or_grind == 0 {
            if jet_mode != 0 {
                let hover_y = 4.6 + (world_time * 4.5).sin() * 0.28;
                let target_y = if hover_y > ramp_y + 1.2 {
                    hover_y
                } else {
                    ramp_y + 1.2
                };
                py = lerp_f32(py, target_y, clamp_f32(dt * 6.5, 0.0, 1.0));
                vy = 0.0;
            } else if airborne != 0 {
                let is_gliding = glide_mode != 0 && vy < 0.0;
                let grav = if is_gliding { 8.4 } else { 30.5 };
                vy -= grav * dt;
                if is_gliding && vy < -3.4 {
                    vy = -3.4;
                }
                py += vy * dt;
                let floor_y = if ramp_y > 0.0 { ramp_y } else { 0.0 };
                if py <= floor_y && vy <= 0.0 {
                    py = floor_y;
                    vy = 0.0;
                    landed = 1.0;
                }
            } else {
                py = if ramp_y > 0.0 { ramp_y } else { 0.0 };
            }
        }

        PLAYER_BUF[0] = px;
        PLAYER_BUF[1] = vx;
        PLAYER_BUF[2] = py;
        PLAYER_BUF[3] = vy;
        PLAYER_BUF[4] = landed;
    }
}

/// Moves all highway traffic vehicles in one tight Rust pass & checks player roof-vault / direct / side-scrape AABB
#[no_mangle]
pub extern "C" fn step_traffic_and_collide(
    count: i32,
    dt: f32,
    px: f32,
    py: f32,
    pz: f32,
    course_len: f32,
) {
    let n = (count as usize).min(MAX_TRAFFIC);
    unsafe {
        TRAFFIC_HIT_OUT[0] = -1;
        TRAFFIC_HIT_OUT[1] = 0;

        for i in 0..n {
            let base = i * 8;
            let active = TRAFFIC_BUF[base + 7];
            if active < 0.0 {
                // blasted
                continue;
            }

            let tx = TRAFFIC_BUF[base];
            let mut tz = TRAFFIC_BUF[base + 1];
            let dir = TRAFFIC_BUF[base + 2];
            let speed = TRAFFIC_BUF[base + 3];
            let width = TRAFFIC_BUF[base + 4];
            let length = TRAFFIC_BUF[base + 5];
            let roof_y = TRAFFIC_BUF[base + 6];

            tz += dir * speed * dt;
            if tz > -18.0 {
                tz = -course_len + 120.0;
            } else if tz < -course_len + 45.0 {
                tz = -95.0;
            }
            TRAFFIC_BUF[base + 1] = tz;

            // Only evaluate collision if not on cooldown (active > 0.5) and no hit recorded yet
            if active > 0.5 && TRAFFIC_HIT_OUT[0] < 0 {
                let dz = (pz - tz).abs();
                let dx = (px - tx).abs();
                let half_l = length * 0.5 + 0.65;
                let half_w = width * 0.5 + 0.55;

                if dz < half_l && dx < half_w {
                    if py >= roof_y - 0.55 && py <= roof_y + 0.85 {
                        TRAFFIC_HIT_OUT[0] = i as i32;
                        TRAFFIC_HIT_OUT[1] = 1; // Roof vault
                    } else if py < roof_y - 0.55 {
                        TRAFFIC_HIT_OUT[0] = i as i32;
                        TRAFFIC_HIT_OUT[1] = if dx < width * 0.42 { 2 } else { 3 }; // 2=direct, 3=scrape
                    }
                }
            }
        }
    }
}

/// Steps all AI rivals in Rust with balanced, fun (less brutal) competitive pace & smooth traffic avoidance
#[no_mangle]
pub extern "C" fn step_rivals_ai(
    rival_count: i32,
    traffic_count: i32,
    dt: f32,
    pz: f32,
    player_speed: f32,
    base_cruise: f32,
    difficulty: f32,
    world_time: f32,
) {
    let nr = (rival_count as usize).min(MAX_RIVALS);
    let nt = (traffic_count as usize).min(MAX_TRAFFIC);
    let lanes: [f32; 3] = [-4.2, 0.0, 4.2];

    unsafe {
        for i in 0..nr {
            let b = i * 10;
            let flags = RIVAL_BUF[b + 9] as i32;
            if (flags & 1) != 0 {
                // remote multiplayer peer — skip AI integration
                continue;
            }

            let mut rx = RIVAL_BUF[b];
            let mut ry = RIVAL_BUF[b + 1];
            let mut rz = RIVAL_BUF[b + 2];
            let mut rvy = RIVAL_BUF[b + 3];
            let mut rspeed = RIVAL_BUF[b + 4];
            let mut target_x = RIVAL_BUF[b + 5];
            let mut lane_timer = RIVAL_BUF[b + 6];
            let mut surge_timer = RIVAL_BUF[b + 7];
            let mut surge_cd = RIVAL_BUF[b + 8];

            let rel_z = rz - pz; // negative = rival ahead, positive = rival behind
            // Fun, approachable, less punishing pace so clean racing & boosts win 1ST!
            let id_f = i as f32;
            let diff_factor = 0.90 + difficulty * 0.015 + id_f * 0.014;
            let mut target_speed = base_cruise * diff_factor;

            // Gentle occasional mini-surge so the pack feels alive without unfairly steamrolling
            if surge_timer > 0.0 {
                surge_timer -= dt;
                target_speed += 4.5 + difficulty * 0.4;
            } else {
                surge_cd -= dt;
                if surge_cd <= 0.0 {
                    surge_timer = 1.05;
                    surge_cd = 7.2 + ((id_f * 1.37 + world_time.sin().abs()) % 3.2);
                }
            }

            // Friendly pack rubber-banding: keeps rivals exciting & visible without being overly competitive
            if rel_z > 30.0 {
                // Gently keep up if very far behind so they stay in the race
                let gentle_catchup = player_speed * 1.03;
                if gentle_catchup > target_speed {
                    target_speed = gentle_catchup;
                }
            } else if rel_z < -12.0 {
                // Ease smoothly when ahead so player can overtake cleanly with jumps, ramps, or boards
                let cap = (base_cruise * 0.90).max(player_speed * 0.85);
                if target_speed > cap {
                    target_speed = cap;
                }
            } else if rel_z.abs() < 10.0 && (flags & 2) != 0 {
                // Close wheel-to-wheel bag snatch window
                target_speed = lerp_f32(target_speed, player_speed * 0.94, 0.35);
            }

            if (flags & 4) != 0 {
                target_speed *= 0.82; // snatch flash
            }
            if (flags & 8) != 0 {
                target_speed *= 0.56; // item slow hit
            }

            rspeed = lerp_f32(rspeed, target_speed, clamp_f32(dt * 3.4, 0.0, 1.0));
            rz -= rspeed * dt;

            // Traffic-aware lane carving
            lane_timer -= dt;
            let mut blocked = false;
            for t in 0..nt {
                let tb = t * 8;
                if TRAFFIC_BUF[tb + 7] < 0.0 {
                    continue;
                }
                let tx = TRAFFIC_BUF[tb];
                let tz = TRAFFIC_BUF[tb + 1];
                let dz_ahead = rz - tz;
                if (tx - target_x).abs() < 1.8 && dz_ahead > -3.0 && dz_ahead < 34.0 {
                    blocked = true;
                    break;
                }
            }

            if blocked || lane_timer <= 0.0 {
                lane_timer = if blocked {
                    0.75
                } else {
                    1.5 + ((id_f * 0.73 + world_time.sin().abs()) % 1.8)
                };
                // Pick a safe lane not blocked by traffic
                let mut best_lane = lanes[1];
                let pick_start =
                    (((world_time * 2.1 + id_f * 3.7).sin() * 0.5 + 0.5) * 3.0) as usize % 3;
                for offset in 0..3 {
                    let cand = lanes[(pick_start + offset) % 3];
                    let mut safe = true;
                    for t in 0..nt {
                        let tb = t * 8;
                        if TRAFFIC_BUF[tb + 7] < 0.0 {
                            continue;
                        }
                        let dz_ahead = rz - TRAFFIC_BUF[tb + 1];
                        if (TRAFFIC_BUF[tb] - cand).abs() < 1.8 && dz_ahead > -3.0 && dz_ahead < 34.0 {
                            safe = false;
                            break;
                        }
                    }
                    if safe {
                        best_lane = cand;
                        break;
                    }
                }
                target_x = best_lane;
            }

            rx = lerp_f32(rx, target_x, clamp_f32(dt * 4.2, 0.0, 1.0));

            // Rival vertical hop gravity
            if ry > 0.0 || rvy > 0.0 {
                rvy -= 28.0 * dt;
                ry += rvy * dt;
                if ry < 0.0 {
                    ry = 0.0;
                    rvy = 0.0;
                }
            }

            RIVAL_BUF[b] = rx;
            RIVAL_BUF[b + 1] = ry;
            RIVAL_BUF[b + 2] = rz;
            RIVAL_BUF[b + 3] = rvy;
            RIVAL_BUF[b + 4] = rspeed;
            RIVAL_BUF[b + 5] = target_x;
            RIVAL_BUF[b + 6] = lane_timer;
            RIVAL_BUF[b + 7] = surge_timer;
            RIVAL_BUF[b + 8] = surge_cd;
        }
    }
}

/// Fast compiled Rust coin magnet & swept anti-tunneling pickup scan — returns count of collected coins in COIN_COLLECTED_OUT
#[no_mangle]
pub extern "C" fn step_coins_magnet(
    count: i32,
    dt: f32,
    px: f32,
    py: f32,
    pz: f32,
    prev_pz: f32,
    magnet_r_sq: f32,
) -> i32 {
    let n = (count as usize).min(MAX_COINS);
    let mut collected_n: usize = 0;
    let pull_t = clamp_f32(dt * 14.0, 0.0, 1.0);
    let target_y = py + 0.9;
    let z_min = if pz < prev_pz { pz } else { prev_pz };
    let z_max = if pz > prev_pz { pz } else { prev_pz };

    unsafe {
        for i in 0..n {
            let b = i * 4;
            if COIN_BUF[b + 3] < 0.5 {
                continue;
            }
            let mut cx = COIN_BUF[b];
            let mut cy = COIN_BUF[b + 1];
            let mut cz = COIN_BUF[b + 2];

            let dz = cz - pz;
            if dz > 18.0 || dz < -120.0 {
                continue;
            }

            let dx = px - cx;
            let dy = target_y - cy;
            let dist_sq = dx * dx + dy * dy + dz * dz;

            if dist_sq < magnet_r_sq && dist_sq > 0.001 {
                cx = lerp_f32(cx, px, pull_t);
                cy = lerp_f32(cy, target_y, pull_t);
                cz = lerp_f32(cz, pz, pull_t);
                COIN_BUF[b] = cx;
                COIN_BUF[b + 1] = cy;
                COIN_BUF[b + 2] = cz;
            }

            let sdz = if cz > z_max {
                cz - z_max
            } else if cz < z_min {
                cz - z_min
            } else {
                0.0
            };
            if sdz.abs() < 1.75 {
                let ndx = px - cx;
                let ndy = target_y - cy;
                if ndx * ndx + ndy * ndy + sdz * sdz < 2.65 {
                    COIN_BUF[b + 3] = 0.0;
                    if collected_n < 64 {
                        COIN_COLLECTED_OUT[collected_n] = i as i32;
                        collected_n += 1;
                    }
                }
            }
        }
    }

    collected_n as i32
}
