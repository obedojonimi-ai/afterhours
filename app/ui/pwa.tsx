"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Icon } from "./icons";

type InstallPromptEvent = Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferredInstallPrompt: InstallPromptEvent | null = null;
const installPromptSubscribers = new Set<(prompt: InstallPromptEvent | null) => void>();
const subscribeWithoutUpdates = () => () => { };
const subscribeInstalled = (callback: () => void) => {
    window.addEventListener("appinstalled", callback);
    return () => window.removeEventListener("appinstalled", callback);
};
const getInstalledSnapshot = () => window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const getIosSnapshot = () => /iPad|iPhone|iPod/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function PwaRegistration() {
    useEffect(() => {
        if ("serviceWorker" in navigator) {
            void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
        }
        const onInstallPrompt = (event: Event) => {
            event.preventDefault();
            deferredInstallPrompt = event as InstallPromptEvent;
            for (const subscriber of installPromptSubscribers) subscriber(deferredInstallPrompt);
        };
        const onInstalled = () => {
            deferredInstallPrompt = null;
            for (const subscriber of installPromptSubscribers) subscriber(null);
        };
        window.addEventListener("beforeinstallprompt", onInstallPrompt);
        window.addEventListener("appinstalled", onInstalled);
        return () => {
            window.removeEventListener("beforeinstallprompt", onInstallPrompt);
            window.removeEventListener("appinstalled", onInstalled);
        };
    }, []);

    return null;
}

export function PwaInstall({ visible }: { visible: boolean }) {
    const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(() => deferredInstallPrompt);
    const [acceptedInstall, setAcceptedInstall] = useState(false);
    const installed = useSyncExternalStore(subscribeInstalled, getInstalledSnapshot, () => false) || acceptedInstall;
    const isIos = useSyncExternalStore(subscribeWithoutUpdates, getIosSnapshot, () => false);
    const [showInstructions, setShowInstructions] = useState(false);

    useEffect(() => {
        const receivePrompt = (prompt: InstallPromptEvent | null) => setInstallPrompt(prompt);
        installPromptSubscribers.add(receivePrompt);
        return () => {
            installPromptSubscribers.delete(receivePrompt);
        };
    }, []);

    if (!visible) return null;

    async function install() {
        if (!installPrompt) {
            setShowInstructions(true);
            return;
        }
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        deferredInstallPrompt = null;
        for (const subscriber of installPromptSubscribers) subscriber(null);
        if (choice.outcome === "accepted") setAcceptedInstall(true);
        setInstallPrompt(null);
    }

    return <>
        <section className="install-card">
            <div className="install-mark"><Icon name="arrow-down" size={20} /></div>
            <div className="install-copy">
                <h2>Take Afterhours with you</h2>
                <p>{installed ? "Afterhours is installed on this device." : "Install the app for a focused, full-screen home-screen experience."}</p>
                <span className="install-size">About 1.1 MB of current app assets; actual storage varies by browser.</span>
            </div>
            {!installed && <button className="primary-btn" type="button" onClick={() => void install()}>
                <Icon name="arrow-down" size={16} /> {isIos ? "How to install" : installPrompt ? "Install app" : "Install options"}
            </button>}
        </section>
        {showInstructions && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowInstructions(false); }}>
            <section className="app-dialog" role="dialog" aria-modal="true" aria-labelledby="install-title">
                <div className="dialog-mark"><Icon name="arrow-down" size={19} /></div>
                <h2 id="install-title">Install Afterhours</h2>
                <p>{isIos
                    ? "In Safari, tap Share, then choose Add to Home Screen and confirm."
                    : "Open your browser menu and choose Install app or Add to Home Screen."}</p>
                <button className="primary-btn dialog-primary" type="button" onClick={() => setShowInstructions(false)}>Got it</button>
            </section>
        </div>}
    </>;
}