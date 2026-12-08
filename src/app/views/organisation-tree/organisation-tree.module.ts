import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';
import { SharedModule } from '../../shared/shared.module';
import { OrganisationTreeRoutingModule } from './organisation-tree-routing.module';
import { OrganisationTreeComponent } from './organisation-tree.component';

@NgModule({
  declarations: [OrganisationTreeComponent],
  imports: [
    CommonModule,
    FormsModule,
    HttpClientModule,
    SharedModule,
    OrganisationTreeRoutingModule,
  ],
})
export class OrganisationTreeModule {}

