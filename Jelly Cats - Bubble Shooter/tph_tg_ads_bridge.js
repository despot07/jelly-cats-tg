(function () {
    const REWARD_BLOCK_ID = "65455";
    const INTERSTITIAL_BLOCK_ID = "int-65452";

    let rewardController = null;
    let interstitialController = null;

    let lastRewardState = "idle"; // "idle" | "granted" | "failed"
    let lastRewardReason = "";

    let lastInterstitialState = "idle"; // "idle" | "done" | "error"

    function initTelegramWebApp() {
        try {
            if (window.Telegram && window.Telegram.WebApp) {
                window.Telegram.WebApp.ready();
                if (typeof window.Telegram.WebApp.expand === "function") {
                    window.Telegram.WebApp.expand();
                }
                return true;
            }
        } catch (e) {
            console.warn("TG WebApp init warning:", e);
        }
        return false;
    }

    function ensureRewardController() {
        if (!rewardController && window.Adsgram && typeof window.Adsgram.init === "function") {
            rewardController = window.Adsgram.init({ blockId: REWARD_BLOCK_ID });
        }
        return rewardController;
    }

    function ensureInterstitialController() {
        if (!interstitialController && window.Adsgram && typeof window.Adsgram.init === "function") {
            interstitialController = window.Adsgram.init({ blockId: INTERSTITIAL_BLOCK_ID });
        }
        return interstitialController;
    }

    window.tgInitPlatform = function () {
        const isTg = initTelegramWebApp();
        ensureRewardController();
        ensureInterstitialController();
        return isTg ? 1 : 0;
    };

    // Вызов Reward-рекламы (блок 65455) для бустеров и второго шанса
    window.tgShowRewardAd = function (reason) {
        lastRewardState = "idle";
        lastRewardReason = reason ? String(reason) : "";

        const ctrl = ensureRewardController();
        if (!ctrl) {
            lastRewardState = "failed";
            return 0;
        }

        ctrl.show()
            .then(function () {
                // Выдаём награду только после завершения просмотра Reward-рекламы
                lastRewardState = "granted";
            })
            .catch(function () {
                // Закрыто раньше времени, ошибка или нет доступной рекламы
                lastRewardState = "failed";
            });

        return 1;
    };

    window.tgPollRewardState = function () {
        const state = lastRewardState;
        if (state !== "idle") {
            lastRewardState = "idle";
        }
        return state;
    };

    window.tgGetRewardReason = function () {
        return lastRewardReason;
    };

    // Опционально: Interstitial-реклама (блок int-65452) для пауз между попытками
    window.tgShowInterstitialAd = function () {
        lastInterstitialState = "idle";
        const ctrl = ensureInterstitialController();
        if (!ctrl) {
            lastInterstitialState = "error";
            return 0;
        }

        ctrl.show()
            .then(function () {
                lastInterstitialState = "done";
            })
            .catch(function () {
                lastInterstitialState = "error";
            });

        return 1;
    };

    window.tgPollInterstitialState = function () {
        const state = lastInterstitialState;
        if (state !== "idle") {
            lastInterstitialState = "idle";
        }
        return state;
    };
})();