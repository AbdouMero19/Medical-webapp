import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  Boxes,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Edit2,
  MapPin,
  Minus,
  Package,
  PackageCheck,
  PackageMinus,
  PackagePlus,
  PackageX,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Truck,
  WalletCards,
  X
} from 'lucide-react'
import type {
  InventoryItem,
  InventoryOverview,
  SessionUser,
  StockStatus
} from '../../../shared/types'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Modal } from '../components/ui/Modal'
import { Pagination } from '../components/ui/Pagination'
import { Select } from '../components/ui/FormField'
import { useToast } from '../components/ui/Toast'
import { InventoryItemModal } from '../features/inventory/InventoryItemModal'
import { InventoryAdjustModal } from '../features/inventory/InventoryAdjustModal'
import { errorMessage, unwrap } from '../lib/api'
import { formatDate, formatMoney } from '../lib/format'

const PAGE_SIZE = 15

interface InventoryPageProps {
  user: SessionUser
}

export function InventoryPage({ user }: InventoryPageProps) {
  const notify = useToast()
  const [overview, setOverview] = useState<InventoryOverview | null>(null)
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [selectedStatus, setSelectedStatus] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)

  // Modals state
  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null)
  const [adjustModalOpen, setAdjustModalOpen] = useState(false)
  const [adjustingItem, setAdjustingItem] = useState<InventoryItem | null>(null)
  const [deletingItem, setDeletingItem] = useState<InventoryItem | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const data = unwrap(
        await window.clinic.getInventoryOverview({
          query,
          category: selectedCategory,
          status: selectedStatus
        })
      )
      setOverview(data)
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [query, selectedCategory, selectedStatus, notify])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 160)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    setPage(1)
  }, [query, selectedCategory, selectedStatus])

  const handleQuickAdjust = async (item: InventoryItem, delta: number) => {
    const newQty = item.quantity + delta
    if (newQty < 0) return
    try {
      unwrap(
        await window.clinic.adjustInventoryQuantity({
          id: item.id,
          delta,
          reason: delta > 0 ? 'Ajout rapide (+1)' : 'Retrait rapide (-1)'
        })
      )
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return
    try {
      setDeleteLoading(true)
      unwrap(await window.clinic.deleteInventoryItem(deletingItem.id))
      notify(`L'article "${deletingItem.name}" a été supprimé de l'inventaire.`)
      setDeletingItem(null)
      await load()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setDeleteLoading(false)
    }
  }

  const items = overview?.items || []
  const stats = overview?.stats || {
    totalItemsCount: 0,
    totalQuantity: 0,
    totalValueMinor: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    expiringSoonCount: 0
  }
  const categories = overview?.categories || []
  const visibleItems = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const isFiltered = query !== '' || selectedCategory !== 'all' || selectedStatus !== 'all'

  const clearFilters = () => {
    setQuery('')
    setSelectedCategory('all')
    setSelectedStatus('all')
  }

  return (
    <div className="page inventory-page">
      <header className="page-header">
        <div className="page-header__title-group">
          <div>
            <span className="overline">Gestion du matériel & pharmacie</span>
            <h1>Inventaire & Équipements</h1>
            <p>Suivi en temps réel des stocks, consommables, instruments, seuils d’alerte et valorisation totale.</p>
          </div>
        </div>
        <div className="page-header__actions">
          <Button
            variant="primary"
            icon={<Plus size={16} />}
            onClick={() => {
              setEditingItem(null)
              setItemModalOpen(true)
            }}
          >
            Nouvel article
          </Button>
        </div>
      </header>

      {/* KPI Stats Cards */}
      <section className="inventory-stats-grid">
        <div className="inventory-stat-card inventory-stat-card--valuation">
          <div className="inventory-stat-card__icon">
            <WalletCards size={24} />
          </div>
          <div className="inventory-stat-card__content">
            <span className="inventory-stat-card__label">Valeur totale du stock</span>
            <strong className="inventory-stat-card__value">
              {formatMoney(stats.totalValueMinor)}
            </strong>
            <small className="inventory-stat-card__sub">
              {stats.totalQuantity} unité(s) au total
            </small>
          </div>
        </div>

        <div className="inventory-stat-card">
          <div className="inventory-stat-card__icon inventory-stat-card__icon--items">
            <Boxes size={24} />
          </div>
          <div className="inventory-stat-card__content">
            <span className="inventory-stat-card__label">Articles référencés</span>
            <strong className="inventory-stat-card__value">{stats.totalItemsCount}</strong>
            <small className="inventory-stat-card__sub">
              Répartis en {categories.length} catégories
            </small>
          </div>
        </div>

        <div
          className={`inventory-stat-card inventory-stat-card--clickable ${stats.lowStockCount > 0 ? 'is-warning' : ''}`}
          onClick={() => setSelectedStatus(selectedStatus === 'low_stock' ? 'all' : 'low_stock')}
          title="Cliquer pour filtrer les articles en stock faible"
        >
          <div className="inventory-stat-card__icon inventory-stat-card__icon--warning">
            <AlertTriangle size={24} />
          </div>
          <div className="inventory-stat-card__content">
            <span className="inventory-stat-card__label">Stock faible (Alerte)</span>
            <strong className="inventory-stat-card__value">{stats.lowStockCount}</strong>
            <small className="inventory-stat-card__sub">
              {stats.lowStockCount > 0 ? 'Réapprovisionnement conseillé' : 'Tous les stocks sont suffisants'}
            </small>
          </div>
        </div>

        <div
          className={`inventory-stat-card inventory-stat-card--clickable ${stats.outOfStockCount > 0 ? 'is-danger' : ''}`}
          onClick={() => setSelectedStatus(selectedStatus === 'out_of_stock' ? 'all' : 'out_of_stock')}
          title="Cliquer pour filtrer les articles en rupture de stock"
        >
          <div className="inventory-stat-card__icon inventory-stat-card__icon--danger">
            <PackageX size={24} />
          </div>
          <div className="inventory-stat-card__content">
            <span className="inventory-stat-card__label">Ruptures de stock</span>
            <strong className="inventory-stat-card__value">{stats.outOfStockCount}</strong>
            <small className="inventory-stat-card__sub">
              {stats.outOfStockCount > 0 ? 'Articles épuisés' : 'Aucune rupture'}
            </small>
          </div>
        </div>
      </section>

      {/* Toolbar / Search & Filters */}
      <section className="list-toolbar inventory-toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher par article, référence, fournisseur, emplacement…"
          />
        </label>

        <Select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          aria-label="Filtrer par catégorie"
          style={{ width: 210 }}
        >
          <option value="all">Toutes les catégories ({categories.length})</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </Select>

        <Select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          aria-label="Filtrer par état de stock"
          style={{ width: 190 }}
        >
          <option value="all">Tous les états de stock</option>
          <option value="in_stock">🟢 En stock normal</option>
          <option value="low_stock">🟠 Stock faible (Alerte)</option>
          <option value="out_of_stock">🔴 Rupture de stock</option>
        </Select>

        {isFiltered && (
          <button
            type="button"
            className="payments-clear-search"
            onClick={clearFilters}
            title="Effacer les filtres"
          >
            <X size={15} /> Effacer les filtres
          </button>
        )}

        <span className="result-count">{items.length} article(s)</span>
      </section>

      {/* Main Table Panel */}
      <section className="panel inventory-panel">
        <header className="inventory-panel-header">
          <div>
            <h2>Articles en stock</h2>
            <p>Ajustez les quantités, suivez les seuils d’alerte et surveillez la valorisation du cabinet.</p>
          </div>
          <Package size={20} />
        </header>

        {loading ? (
          <div className="loading-list">
            {[1, 2, 3, 4, 5].map((i) => (
              <i key={i} />
            ))}
          </div>
        ) : items.length > 0 ? (
          <>
            <div className="inventory-table-head">
              <span>Désignation & Catégorie</span>
              <span>État du stock</span>
              <span>Prix d'achat</span>
              <span>Valeur totale</span>
              <span>Emplacement / Fournisseur</span>
              <span>Actions</span>
            </div>

            <div className="inventory-table-list">
              {visibleItems.map((item) => {
                const isLow = item.status === 'low_stock'
                const isOut = item.status === 'out_of_stock'

                return (
                  <article key={item.id} className="inventory-table-row">
                    {/* Article & Details */}
                    <div className="inventory-row__identity">
                      <strong className="inventory-row__name">{item.name}</strong>
                      <div className="inventory-row__meta-tags">
                        <span className="inventory-category-chip">{item.category}</span>
                        {item.sku && <span className="inventory-sku-chip">Réf: {item.sku}</span>}
                        {item.expiryDate && (
                          <span className="inventory-expiry-chip" title="Date de péremption">
                            <Calendar size={12} /> {formatDate(item.expiryDate)}
                          </span>
                        )}
                      </div>
                      {item.notes && <small className="inventory-row__notes">{item.notes}</small>}
                    </div>

                    {/* Stock Status & Level */}
                    <div className="inventory-row__stock">
                      <div className="inventory-stock-counter">
                        <button
                          type="button"
                          className="inventory-counter-btn"
                          onClick={() => handleQuickAdjust(item, -1)}
                          disabled={item.quantity <= 0}
                          title="Diminuer la quantité (-1)"
                        >
                          <Minus size={13} />
                        </button>
                        <span className="inventory-counter-value">
                          <strong>{item.quantity}</strong>
                          <small>{item.unit}</small>
                        </span>
                        <button
                          type="button"
                          className="inventory-counter-btn"
                          onClick={() => handleQuickAdjust(item, 1)}
                          title="Augmenter la quantité (+1)"
                        >
                          <Plus size={13} />
                        </button>
                      </div>

                      <div className="inventory-stock-badge-wrap">
                        {isOut ? (
                          <span className="inventory-status-badge inventory-status-badge--out">
                            <PackageX size={12} /> Rupture de stock
                          </span>
                        ) : isLow ? (
                          <span className="inventory-status-badge inventory-status-badge--low">
                            <AlertTriangle size={12} /> Stock faible (Seuil: {item.warningThreshold})
                          </span>
                        ) : (
                          <span className="inventory-status-badge inventory-status-badge--ok">
                            <CheckCircle2 size={12} /> En stock (Seuil: {item.warningThreshold})
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Unit Price */}
                    <div className="inventory-row__unit-price">
                      <strong>{formatMoney(item.unitPriceMinor)}</strong>
                      <small>par {item.unit}</small>
                    </div>

                    {/* Total Valuation */}
                    <div className="inventory-row__total-value">
                      <strong>{formatMoney(item.totalValueMinor)}</strong>
                      <small>{item.quantity} × {formatMoney(item.unitPriceMinor)}</small>
                    </div>

                    {/* Location & Supplier */}
                    <div className="inventory-row__location-supplier">
                      {item.location ? (
                        <span className="inventory-loc-tag" title="Emplacement">
                          <MapPin size={12} /> {item.location}
                        </span>
                      ) : (
                        <small className="inventory-muted-text">Emplacement non défini</small>
                      )}
                      {item.supplier && (
                        <span className="inventory-sup-tag" title="Fournisseur">
                          <Truck size={12} /> {item.supplier}
                        </span>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="inventory-row__actions">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setAdjustingItem(item)
                          setAdjustModalOpen(true)
                        }}
                        title="Ajuster le stock avec motif"
                      >
                        Ajuster
                      </Button>
                      <button
                        type="button"
                        className="inventory-action-icon-btn"
                        onClick={() => {
                          setEditingItem(item)
                          setItemModalOpen(true)
                        }}
                        title="Modifier l'article"
                      >
                        <Edit2 size={15} />
                      </button>
                      {user.role === 'chief_doctor' && (
                        <button
                          type="button"
                          className="inventory-action-icon-btn inventory-action-icon-btn--danger"
                          onClick={() => setDeletingItem(item)}
                          title="Supprimer de l'inventaire"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          </>
        ) : (
          <EmptyState
            icon={<Package size={28} />}
            title={isFiltered ? 'Aucun article correspondant' : 'Inventaire vide'}
            description={
              isFiltered
                ? 'Modifiez votre recherche ou réinitialisez les filtres pour afficher d’autres articles.'
                : 'Ajoutez votre premier consommable, instrument ou équipement pour démarrer le suivi.'
            }
            action={
              !isFiltered ? (
                <Button
                  variant="primary"
                  icon={<Plus size={16} />}
                  onClick={() => {
                    setEditingItem(null)
                    setItemModalOpen(true)
                  }}
                >
                  Ajouter un premier article
                </Button>
              ) : undefined
            }
          />
        )}

        {!loading && items.length > 0 && (
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            totalItems={items.length}
            onPageChange={setPage}
          />
        )}
      </section>

      {/* Add / Edit Modal */}
      <InventoryItemModal
        open={itemModalOpen}
        item={editingItem}
        categories={categories}
        onClose={() => {
          setItemModalOpen(false)
          setEditingItem(null)
        }}
        onSaved={load}
      />

      {/* Adjust Quantity Modal */}
      <InventoryAdjustModal
        open={adjustModalOpen}
        item={adjustingItem}
        onClose={() => {
          setAdjustModalOpen(false)
          setAdjustingItem(null)
        }}
        onSaved={load}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        title="Supprimer cet article de l'inventaire ?"
        subtitle={deletingItem ? `Article : ${deletingItem.name} (${deletingItem.category})` : ''}
        footer={
          <div className="modal-footer-actions">
            <Button variant="secondary" onClick={() => setDeletingItem(null)} disabled={deleteLoading}>
              Annuler
            </Button>
            <Button
              variant="danger"
              onClick={handleDeleteConfirm}
              disabled={deleteLoading}
              icon={<Trash2 size={16} />}
            >
              {deleteLoading ? 'Suppression…' : 'Confirmer la suppression'}
            </Button>
          </div>
        }
      >
        <p style={{ color: 'var(--muted)', fontSize: '0.92rem', lineHeight: 1.5 }}>
          Êtes-vous sûr de vouloir supprimer définitivement cet article de l’inventaire ? Cette opération est irréversible et sera consignée dans le journal d’activité du cabinet.
        </p>
      </Modal>
    </div>
  )
}
