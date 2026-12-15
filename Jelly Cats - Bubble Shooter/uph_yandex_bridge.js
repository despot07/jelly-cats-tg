// Делаем фон страницы index.html черным (убирает белые полосы по бокам)
(function() {
    const style = document.createElement('style');
    style.textContent = 'html, body { background: #000000 !important; background-color: #000000 !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; }';
    (document.head || document.documentElement).appendChild(style);
})();

let ysdk = null;
let yaPlayer = null;
let yaPayments = null;
let yaEvents = [];

let yaMouseNormX = 0.5;
let yaMouseNormY = 0.5;
let yaMouseDown = 0;

function ya_unlock_audio() {
    if (typeof g_WebAudioContext !== 'undefined' && g_WebAudioContext && g_WebAudioContext.state === 'suspended') {
        g_WebAudioContext.resume();
    }
}
window.addEventListener('pointerdown', ya_unlock_audio, { once: true });
window.addEventListener('touchstart', ya_unlock_audio, { once: true });
window.addEventListener('keydown', ya_unlock_audio, { once: true });

document.addEventListener('contextmenu', function(e) {
    e.preventDefault();
});

document.addEventListener('visibilitychange', function() {
    if (document.hidden) {
        yaEvents.push("tab_hide");
    } else {
        yaEvents.push("tab_show");
    }
});

function ya_update_pointer(e) {
    const canvas = document.getElementById('canvas') || document.querySelector('canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
        yaMouseNormX = (e.clientX - rect.left) / rect.width;
        yaMouseNormY = (e.clientY - rect.top) / rect.height;
    }
}

window.addEventListener('pointerdown', function(e) {
    yaMouseDown = 1;
    ya_update_pointer(e);
    const canvas = document.getElementById('canvas') || document.querySelector('canvas');
    if (canvas && canvas.setPointerCapture && e.pointerId !== undefined) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    }
}, true);

window.addEventListener('pointermove', function(e) {
    ya_update_pointer(e);
}, true);

window.addEventListener('pointerup', function(e) {
    ya_update_pointer(e);
    yaMouseDown = 0;
}, true);

window.addEventListener('pointercancel', function() {
    yaMouseDown = 0;
}, true);

function ya_get_mouse_x() { return yaMouseNormX * 720; }
function ya_get_mouse_y() { return yaMouseNormY * 1280; }
function ya_is_mouse_down() { return yaMouseDown; }

function ya_pop_event() {
    return yaEvents.length > 0 ? yaEvents.shift() : "";
}
function ya_init() {
    function startSDK() {
        if (typeof YaGames === 'undefined') return;
        YaGames.init().then(function(_ysdk) {
            ysdk = _ysdk;
            yaEvents.push("init_ok");

            if (ysdk.environment && ysdk.environment.i18n && ysdk.environment.i18n.lang) {
                let lang = (ysdk.environment.i18n.lang === 'ru') ? 'ru' : 'en';
                yaEvents.push("lang:" + lang);
            }

            if (ysdk.features && ysdk.features.LoadingAPI) {
                ysdk.features.LoadingAPI.ready();
            }

            ysdk.getPlayer({ scopes: false }).then(function(_player) {
                yaPlayer = _player;
                return yaPlayer.getData(['best_score', 'coins', 'shop_data']);
            }).then(function(data) {
                if (data) {
                    if (data.best_score) yaEvents.push("cloud_score:" + data.best_score);
                    if (data.coins) yaEvents.push("cloud_coins:" + data.coins);
                    if (data.shop_data) yaEvents.push("cloud_shop:" + data.shop_data);
                }
            }).catch(function() {});

            // Проверяем незавершённые покупки монет
            if (ysdk.getPayments) {
                ysdk.getPayments({ signed: false }).then(function(_payments) {
                    yaPayments = _payments;
                    return yaPayments.getPurchases();
                }).then(function(purchases) {
                    if (purchases) {
                        purchases.forEach(function(p) {
        if (p.productID === 'coins_100' || p.productID === 'coins_1000') {
            yaPayments.consumePurchase(p.purchaseToken);
            yaEvents.push("iap_ok:" + p.productID);
                            }
                        });
                    }
                }).catch(function() {});
            }

            ya_load_leaderboard();
        }).catch(function(err) {
            console.warn("YaGames init error:", err);
        });
    }

    if (typeof YaGames !== 'undefined') {
        startSDK();
    } else {
        let script = document.createElement('script');
        script.src = '/sdk.js';
        script.onload = startSDK;
        document.head.appendChild(script);
    }
    return 1;
}

function ya_buy_product(productId) {
    if (!yaPayments) {
        console.warn("Payments SDK not ready");
        return 0;
    }
    yaPayments.purchase({ id: productId }).then(function(purchase) {
        if (purchase && purchase.purchaseToken) {
            yaPayments.consumePurchase(purchase.purchaseToken);
        }
        yaEvents.push("iap_ok:" + productId);
    }).catch(function(err) {
        console.warn("Purchase canceled or failed:", err);
    });
    return 1;
}
function ya_load_leaderboard() {
    if (!ysdk || !ysdk.leaderboards) return 0;
    ysdk.leaderboards.getEntries('main', { quantityTop: 5, includeUser: true })
        .then(function(res) {
            if (!res || !res.entries) return;
            let list = res.entries.map(function(entry) {
                let name = (entry.player && entry.player.publicName) ? entry.player.publicName : "Player";
                return entry.rank + "|" + name + "|" + entry.score;
            });
            yaEvents.push("lb_data:" + list.join(";"));
        })
        .catch(function(err) {
            console.warn("LB getEntries error:", err);
        });
    return 1;
}

function ya_gameplay_start() {
    if (ysdk && ysdk.features && ysdk.features.GameplayAPI) {
        ysdk.features.GameplayAPI.start();
    }
    return 1;
}

function ya_gameplay_stop() {
    if (ysdk && ysdk.features && ysdk.features.GameplayAPI) {
        ysdk.features.GameplayAPI.stop();
    }
    return 1;
}

function ya_show_rewarded(rewardTag) {
    if (!ysdk) return 0;
    ysdk.adv.showRewardedVideo({
        callbacks: {
            onOpen: function() { yaEvents.push("ad_open"); },
            onRewarded: function() { yaEvents.push("reward:" + rewardTag); },
            onClose: function() { yaEvents.push("ad_close"); },
            onError: function() { yaEvents.push("ad_close"); }
        }
    });
    return 1;
}

function ya_show_fullscreen() {
    if (!ysdk) return 0;
    ysdk.adv.showFullscreenAdv({
        callbacks: {
            onOpen: function() { yaEvents.push("ad_open"); },
            onClose: function() { yaEvents.push("ad_close"); },
            onError: function() { yaEvents.push("ad_close"); }
        }
    });
    return 1;
}

function ya_save_score(score) {
    if (yaPlayer) {
        yaPlayer.setData({ best_score: score }, true).catch(function() {});
    }
    if (ysdk && ysdk.leaderboards) {
        ysdk.leaderboards.setScore('main', score)
            .then(function() {
                ya_load_leaderboard();
            })
            .catch(function(err) {
                console.warn("LB setScore error:", err);
                ya_load_leaderboard();
            });
    }
    return 1;
}

function ya_save_progress(score, coins, shopData) {
    if (yaPlayer) {
        yaPlayer.setData({ best_score: score, coins: coins, shop_data: shopData }, true).catch(function() {});
    }
    return 1;
}

function ya_buy_product(productId) {
    if (!yaPayments) {
        console.warn("Payments SDK not ready");
        return 0;
    }
    yaPayments.purchase({ id: productId }).then(function(purchase) {
        yaEvents.push("iap_ok:" + productId);
    }).catch(function(err) {
        console.warn("Purchase canceled or failed:", err);
    });
    return 1;
}