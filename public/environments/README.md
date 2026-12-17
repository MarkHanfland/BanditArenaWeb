# GLB viewer environments

HDR lighting for `@google/model-viewer` (IBL / reflections). Sourced from
[google/model-viewer shared-assets](https://github.com/google/model-viewer/tree/master/packages/shared-assets/environments)
(Poly Haven CC0 derivatives).

| File | Use |
| --- | --- |
| `aircraft_workshop_01_1k.hdr` | Default product lighting (industrial / treadmill) |
| `neutral.hdr` | Fallback grayscale commerce lighting |

Only `environment-image` is applied in the console (not `skybox-image`), so the
dark UI chrome stays intact while materials get real specular response.
