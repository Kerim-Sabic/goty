"""Optional process-only Cycles GPU selection. Load before a shot with --factory-startup.
No Blender preferences are saved. Fail explicitly if no supported device exists.
"""
import bpy

from bpy.app.handlers import persistent


@persistent
def configure(scene=None, *_):
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.refresh_devices()
    for backend in ('OPTIX', 'CUDA', 'METAL', 'HIP'):
        devices = [d for d in prefs.devices if d.type == backend]
        if devices:
            prefs.compute_device_type = backend
            target = devices[0]
            for d in prefs.devices:
                d.use = d.id == target.id and d.type == backend
            scene = scene if isinstance(scene, bpy.types.Scene) else bpy.context.scene
            scene.cycles.device = 'GPU'
            scene.cycles.denoising_use_gpu = True
            scene.render.use_persistent_data = True
            print('Cycles selected', backend, target.name, flush=True)
            break
    else:
        raise RuntimeError('No supported GPU detected. Omit the device helper to use the CPU.')


# Loading a factory scene clears the process preferences too. Apply after
# that reset, once the shot script has built the actual scene.
bpy.app.handlers.render_pre.append(configure)
configure()
