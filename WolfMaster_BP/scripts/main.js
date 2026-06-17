import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

const cooldowns = new Map();

world.beforeEvents.itemUse.subscribe((event) => {
    const { source: player, itemStack } = event;

    if (itemStack.typeId !== "tutorial:collar_domador") return;

    const now = Date.now();
    const lastUse = cooldowns.get(player.id) || 0;
    const COOLDOWN_TIME = 2000;

    if (now - lastUse < COOLDOWN_TIME) {
        const remaining = Math.ceil((COOLDOWN_TIME - (now - lastUse)) / 1000);
        player.sendMessage("§cEspera " + remaining + "s para volver a usar el collar.");
        event.cancel = true;
        return;
    }

    event.cancel = true;

    // Abrir menú en el siguiente tick
    system.run(() => {
        openTamerMenu(player);
    });
});

function openTamerMenu(player) {
    const wolves = getOwnedWolves(player);

    const form = new ActionFormData()
        .title("§lCollar de Domador")
        .body(`Gestiona tus lobos domesticados en un radio de 50 bloques.\nEncontrados: ${wolves.length} lobos propios.`);

    form.button("§2Sentar TODOS mis lobos", "textures/ui/icon_lock");
    form.button("§aLevantar TODOS mis lobos", "textures/ui/refresh_light");

    // Añadir botones individuales para cada lobo
    for (const wolfData of wolves) {
        const stateText = wolfData.isSitting ? "§8(Sentado)" : "§7(De pie)";
        form.button(`${wolfData.name}\n${stateText}`);
    }

    form.show(player).then((response) => {
        if (response.canceled) return;

        cooldowns.set(player.id, Date.now());

        if (response.selection === 0) {
            manageWolves(player, true);
        } else if (response.selection === 1) {
            manageWolves(player, false);
        } else {
            const selectedWolf = wolves[response.selection - 2];
            if (selectedWolf) {
                openIndividualWolfMenu(player, selectedWolf);
            }
        }
    });
}

function openIndividualWolfMenu(player, wolfData) {
    const wolf = wolfData.entity;
    if (!wolf.isValid()) {
        player.sendMessage("§cEl lobo ya no es válido.");
        return;
    }

    const state = wolfData.isSitting ? "§8sentado" : "§7de pie";
    const action = wolfData.isSitting ? "§aLevantar" : "§2Sentar";

    const form = new ActionFormData()
        .title(`Gestionar: ${wolfData.name}`)
        .body(`Este lobo está actualmente ${state}.`)
        .button(`${action} lobo`)
        .button("§8Volver al menú principal");

    form.show(player).then((response) => {
        if (response.canceled) return;

        if (response.selection === 0) {
            const sittable = wolf.getComponent("minecraft:sittable");
            if (sittable) {
                system.run(() => {
                    try {
                        sittable.isSitting = !wolfData.isSitting;
                        const finalAction = !wolfData.isSitting ? "§2sentado" : "§alevantado";
                        player.sendMessage(`§b${wolfData.name} ha sido ${finalAction}.`);
                    } catch (e) {
                        player.sendMessage("§cError al cambiar el estado del lobo.");
                    }
                });
            }
        } else if (response.selection === 1) {
            system.run(() => {
                openTamerMenu(player);
            });
        }
    });
}

function getOwnedWolves(player) {
    const entities = player.dimension.getEntities({
        location: player.location,
        maxDistance: 50
    });

    const ownedWolves = [];
    let lastFoundOwnerId = null;

    for (const entity of entities) {
        if (entity.typeId !== "minecraft:wolf") continue;

        const tameable = entity.getComponent("minecraft:tameable");
        if (!tameable) continue;

        const ownerId = tameable.tamedToPlayerId || tameable.tamedToPlayer?.id;

        if (!ownerId) continue;
        lastFoundOwnerId = ownerId;

        if (isSameId(player.id, ownerId)) {
            const nameable = entity.getComponent("minecraft:nameable");
            const name = nameable?.nameTag || "Lobo";
            const sittable = entity.getComponent("minecraft:sittable");

            ownedWolves.push({
                entity: entity,
                name: name,
                isSitting: sittable ? sittable.isSitting : false,
                location: entity.location
            });
        }
    }

    // Debug si no encuentra nada pero hay lobos
    if (ownedWolves.length === 0 && lastFoundOwnerId) {
        compareIds(player.id, lastFoundOwnerId, player);
    }

    return ownedWolves;
}

function isSameId(id1, id2) {
    if (!id1 || !id2) return false;
    const s1 = String(id1).trim();
    const s2 = String(id2).trim();
    return s1 === s2;
}

function compareIds(id1, id2, player) {
    const s1 = String(id1);
    const s2 = String(id2);

    let debugMsg = `§8[Debug] Tu ID: ${s1} (${s1.length}) | Dueño: ${s2} (${s2.length})`;

    // Verificación de tipos
    debugMsg += `\n§8Tipos: P(${typeof id1}) O(${typeof id2})`;

    if (s1 !== s2) {
        let diffIdx = -1;
        for (let i = 0; i < Math.max(s1.length, s2.length); i++) {
            if (s1[i] !== s2[i]) {
                diffIdx = i;
                break;
            }
        }
        if (diffIdx !== -1) {
            debugMsg += `\n§cDiff en idx ${diffIdx}: '${s1[diffIdx]}' (char:${s1.charCodeAt(diffIdx)}) vs '${s2[diffIdx]}' (char:${s2.charCodeAt(diffIdx)})`;
        }
    } else {
        debugMsg += "\n§a¡Los strings coinciden exactamente!";
    }
    player.sendMessage(debugMsg);
}

function manageWolves(player, shouldSit) {
    const wolves = getOwnedWolves(player);
    let count = 0;

    for (const wolfData of wolves) {
        const sittable = wolfData.entity.getComponent("minecraft:sittable");
        if (sittable) {
            try {
                sittable.isSitting = shouldSit;
                count++;
            } catch (e) {
                console.warn("Error setting isSitting: " + e);
            }
        }
    }

    if (count === 0) {
        // El mensaje de debug ya se envía en getOwnedWolves si hay dueños no coincidentes
    } else {
        const accion = shouldSit ? "§2sentados" : "§alevantados";
        player.sendMessage("§b¡Éxito! " + count + " lobos " + accion + ".");
    }
}
