import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

const cooldowns = new Map();

// Suscribirse al evento de uso de ítem
world.beforeEvents.itemUse.subscribe((event) => {
    const { source: player, itemStack } = event;

    if (itemStack.typeId !== "tutorial:collar_domador") return;

    const now = Date.now();
    const lastUse = cooldowns.get(player.id) || 0;
    const COOLDOWN_TIME = 3000;

    if (now - lastUse < COOLDOWN_TIME) {
        const remaining = Math.ceil((COOLDOWN_TIME - (now - lastUse)) / 1000);
        player.sendMessage(`§cEspera ${remaining}s para volver a usar el collar.`);
        event.cancel = true;
        return;
    }

    // Cancelamos el uso estándar para procesar nuestra UI
    event.cancel = true;

    // Abrimos el menú en el siguiente tick
    system.run(() => {
        openTamerMenu(player);
    });
});

function openTamerMenu(player) {
    const form = new ActionFormData()
        .title("§lCollar de Domador")
        .body("Gestiona tus lobos domesticados en un radio de 50 bloques.")
        .button("Sentar todos mis lobos", "textures/ui/icon_lock")
        .button("Levantar todos mis lobos", "textures/ui/refresh_light");

    form.show(player).then((response) => {
        if (response.canceled) return;

        // Establecer cooldown tras una acción exitosa
        cooldowns.set(player.id, Date.now());

        const shouldSit = response.selection === 0;
        manageWolves(player, shouldSit);
    });
}

function manageWolves(player, shouldSit) {
    const wolves = player.dimension.getEntities({
        type: "minecraft:wolf",
        location: player.location,
        maxDistance: 50
    });

    let count = 0;
    for (const wolf of wolves) {
        const tameable = wolf.getComponent("minecraft:tameable");
        // Verificar si el lobo es del jugador
        if (tameable && tameable.tamerId === player.id) {
            const isSitting = wolf.getComponent("minecraft:is_sitting");

            // Intentamos cambiar el estado de sentado
            // En Minecraft Bedrock Scripting API v1.13.0, 'is_sitting' puede requerir un trigger de evento
            // o setear la propiedad si está disponible.
            // Usaremos el método más robusto: disparar eventos de la entidad.

            if (shouldSit) {
                // Forzar sentado disparando el evento de tamed que por defecto los sienta
                wolf.triggerEvent("minecraft:on_tame");
            } else {
                // Para levantar, si 'is_sitting' no es mutable, teletransportamos levemente o usamos un comando
                // En muchas versiones, simplemente quitando el componente o disparando un evento de "salto" funciona.
                // Pero lo más limpio es usar comandos si la API de componentes falla.
                player.runCommandAsync(`execute as ${wolf.id} run tp @s ~ ~0.1 ~`);
            }
            count++;
        }
    }

    player.sendMessage(`§aAcción realizada sobre ${count} lobos.`);
}
