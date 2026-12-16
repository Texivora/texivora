import { z } from 'zod';
import { Assets } from '../../services/assets';
import { define } from './define';

const projectInput = z.object({ projectId: z.uuid() }).strict();
const assetInput = projectInput.extend({ assetId: z.uuid() });

export const assets = {
  list: define
    .member('project_assets.list')
    .input(projectInput)
    .run(({ projectId }) =>
      Assets.use((service) => service.listAssets(projectId)),
    ),
  delete: define
    .member('project_asset.delete')
    .input(assetInput)
    .run(({ projectId, assetId }) =>
      Assets.use((service) => service.deleteAsset(projectId, assetId)),
    ),
};
