import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { OrganisationTreeComponent } from './organisation-tree.component';

const routes: Routes = [
  {
    path: '',
    component: OrganisationTreeComponent,
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class OrganisationTreeRoutingModule {}

