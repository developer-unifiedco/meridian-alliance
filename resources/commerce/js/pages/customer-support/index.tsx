import { SupportWorkspace } from '@/components/support/workspace';
import type { WorkspaceProps } from '@/components/support/ticket';

export default function CustomerSupport(props: WorkspaceProps) {
    return <SupportWorkspace {...props} admin={false} />;
}
