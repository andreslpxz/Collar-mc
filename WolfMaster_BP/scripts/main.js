import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

const cooldowns = new Map();

world.beforeEvents.itemUse.subscribe((event) => {
    const { source: player, itemStack } = event;

    if (itemStack.typeId !== "tutorial:collar_domador") return;

    const now = Date.now();
    const lastUse = cooldowns.get(player.id) || 0;
    const COOLDOWN_TIME = 3000;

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
    const form = new ActionFormData()
        .title("§lCollar de Domador")
        .body("Gestiona tus lobos domesticados en un radio de 50 bloques.")
        .button("§2Sentar todos mis lobos", "textures/ui/icon_lock")
        .button("§aLevantar todos mis lobos", "textures/ui/refresh_light");

    form.show(player).then((response) => {
        if (response.canceled) return;

        cooldowns.set(player.id, Date.now());

        const shouldSit = response.selection === 0;

        system.run(() => {
            manageWolves(player, shouldSit);
        });
    });
}

function manageWolves(player, shouldSit) {
    // Buscar todas las entidades en el radio
    const entities = player.dimension.getEntities({
        location: player.location,
        maxDistance: 50
    });

    // Filtrar lobos manualmente
    const wolves = entities.filter(e => e.typeId === "minecraft:wolf");

    let count = 0;
    let totalWolves = wolves.length;
    let ownedByPlayer = 0;
    let lastCheckedOwnerId = "ninguno";

    for (const wolf of wolves) {
        const tameable = wolf.getComponent("minecraft:tameable");

        if (!tameable) continue;

        // Intentar obtener el ID del dueño de varias formas para mayor compatibilidad
        const ownerId = tameable.tamedToPlayerId || tameable.tamedToPlayer?.id;

        if (!ownerId) continue;

        lastCheckedOwnerId = ownerId;

        // Comparación robusta convirtiendo ambos a String
        if (String(ownerId) !== String(player.id)) {
            continue;
        }

        ownedByPlayer++;

        const sittable = wolf.getComponent("minecraft:sittable");
        if (!sittable) continue;

        try {
            sittable.isSitting = shouldSit;
            count++;
        } catch (e) {
            console.warn("Error setting isSitting: " + e);
        }
    }

    if (count === 0) {
        if (totalWolves === 0) {
            player.sendMessage("§eNo se encontró ningún lobo en 50 bloques.");
        } else if (ownedByPlayer === 0) {
            player.sendMessage("§eSe encontraron " + totalWolves + " lobos, pero ninguno te pertenece.");
            player.sendMessage("§8[Debug] Tu ID: " + player.id + " | Dueño detectado: " + lastCheckedOwnerId);
        } else {
            player.sendMessage("§eTus lobos ya están en el estado deseado.");
        }
    } else {
        const accion = shouldSit ? "§2sentados" : "§alevantados";
        player.sendMessage("§b¡Éxito! " + count + " lobos " + accion + ".");
    }
}
